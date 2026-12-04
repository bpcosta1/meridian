package app.meridian.android.core.network

import android.os.Build
import app.meridian.android.core.config.SessionStore
import app.meridian.android.core.util.normalizeServerUrl
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import java.util.concurrent.TimeUnit

class MeridianApiException(
    val statusCode: Int,
    override val message: String,
) : Exception(message)

class MeridianApi(
    private val sessionStore: SessionStore,
) {
    val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    val httpClient = HttpClient(OkHttp) {
        engine {
            config {
                connectTimeout(15, TimeUnit.SECONDS)
                readTimeout(30, TimeUnit.SECONDS)
                writeTimeout(30, TimeUnit.SECONDS)
                pingInterval(20, TimeUnit.SECONDS)
            }
        }
        install(ContentNegotiation) {
            json(json)
        }
        install(WebSockets)
    }

    private val refreshMutex = Mutex()

    private fun deviceName(): String =
        listOf(Build.MANUFACTURER, Build.MODEL)
            .filter { it.isNotBlank() }
            .joinToString(" ")
            .take(120)
            .ifBlank { "Meridian Android" }

    private fun baseUrl(override: String? = null): String {
        val raw = override ?: sessionStore.getServerUrl()
        return normalizeServerUrl(raw)
    }

    private suspend inline fun <reified T> parseOrThrow(response: HttpResponse): T {
        if (response.status.isSuccess()) {
            return response.body()
        }
        val raw = runCatching { response.bodyAsText() }.getOrDefault("")
        val parsed = runCatching { json.decodeFromString<MeridianErrorEnvelope>(raw) }.getOrNull()
        val message = parsed?.error?.message?.takeIf { it.isNotBlank() }
            ?: "Request failed (${response.status.value})"
        throw MeridianApiException(response.status.value, message)
    }

    private suspend fun refreshTokensLocked(failedAccessToken: String?): Boolean =
        refreshMutex.withLock {
            val latestAccess = sessionStore.getAccessToken()
            if (!latestAccess.isNullOrBlank() && latestAccess != failedAccessToken) {
                return true
            }
            val refreshToken = sessionStore.getRefreshToken()
            if (refreshToken.isNullOrBlank()) {
                sessionStore.clearSession()
                return false
            }

            return try {
                val res = httpClient.post("${baseUrl()}/api/v1/auth/refresh") {
                    contentType(ContentType.Application.Json)
                    setBody(RefreshBody(refreshToken = refreshToken, deviceName = deviceName()))
                }
                if (res.status.isSuccess()) {
                    val session: AuthSessionResponse = res.body()
                    sessionStore.saveAuthSession(
                        user = session.user,
                        accessToken = session.accessToken,
                        refreshToken = session.refreshToken,
                    )
                    true
                } else {
                    if (res.status == HttpStatusCode.Unauthorized || res.status == HttpStatusCode.Forbidden) {
                        sessionStore.clearSession()
                    }
                    false
                }
            } catch (_: Throwable) {
                false
            }
        }

    private suspend inline fun <reified T> authorized(
        noinline block: suspend (accessToken: String, urlBase: String) -> HttpResponse,
    ): T {
        val currentToken = sessionStore.getAccessToken()
        val tokenToUse = if (currentToken.isNullOrBlank()) {
            if (!refreshTokensLocked(null)) {
                throw MeridianApiException(401, "Session expired. Please sign in again.")
            }
            sessionStore.getAccessToken().orEmpty()
        } else {
            currentToken
        }

        val url = baseUrl()
        var res = block(tokenToUse, url)
        if (res.status == HttpStatusCode.Unauthorized) {
            if (refreshTokensLocked(tokenToUse)) {
                val refreshedToken = sessionStore.getAccessToken().orEmpty()
                res = block(refreshedToken, url)
            }
        }
        return parseOrThrow(res)
    }

    private fun HttpRequestBuilder.withAuth(token: String) {
        header(HttpHeaders.Authorization, "Bearer $token")
        header("X-Client-Type", "android")
    }

    suspend fun getMeta(serverUrlOverride: String? = null): MetaResponse {
        val url = baseUrl(serverUrlOverride)
        val res = httpClient.get("$url/api/v1/meta")
        return parseOrThrow(res)
    }

    suspend fun login(serverUrl: String, email: String, password: String): AuthSessionResponse {
        val url = baseUrl(serverUrl)
        val res = httpClient.post("$url/api/v1/auth/login") {
            contentType(ContentType.Application.Json)
            setBody(LoginBody(email = email.trim(), password = password, deviceName = deviceName()))
        }
        val session: AuthSessionResponse = parseOrThrow(res)
        sessionStore.setServerUrl(url)
        sessionStore.saveAuthSession(session.user, session.accessToken, session.refreshToken)
        return session
    }

    suspend fun register(
        serverUrl: String,
        name: String,
        email: String,
        password: String,
        homeCurrency: String = "USD",
    ): AuthSessionResponse {
        val url = baseUrl(serverUrl)
        val res = httpClient.post("$url/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(
                RegisterBody(
                    email = email.trim(),
                    name = name.trim(),
                    password = password,
                    homeCurrency = homeCurrency,
                    deviceName = deviceName(),
                ),
            )
        }
        val session: AuthSessionResponse = parseOrThrow(res)
        sessionStore.setServerUrl(url)
        sessionStore.saveAuthSession(session.user, session.accessToken, session.refreshToken)
        return session
    }

    suspend fun logout() {
        val refreshToken = sessionStore.getRefreshToken()
        runCatching {
            val token = sessionStore.getAccessToken()
            httpClient.post("${baseUrl()}/api/v1/auth/logout") {
                contentType(ContentType.Application.Json)
                if (!token.isNullOrBlank()) withAuth(token)
                setBody(LogoutBody(refreshToken = refreshToken))
            }
        }
        sessionStore.clearSession()
    }

    suspend fun listTrips(): List<TripListItemDto> =
        authorized<TripListResponse> { token, url ->
            httpClient.get("$url/api/v1/trips") {
                withAuth(token)
                url { parameters.append("archived", "all") }
            }
        }.trips

    suspend fun createTrip(body: TripCreateBody): TripDto =
        authorized<TripResponse> { token, url ->
            httpClient.post("$url/api/v1/trips") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.trip

    suspend fun duplicateTrip(tripId: String, title: String? = null): TripDto =
        authorized<TripResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/duplicate") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(DuplicateTripBody(title = title))
            }
        }.trip

    suspend fun syncTrip(tripId: String, since: String? = null): TripSyncResponse =
        authorized { token, url ->
            httpClient.get("$url/api/v1/trips/$tripId/sync") {
                withAuth(token)
                if (!since.isNullOrBlank()) {
                    url { parameters.append("since", since) }
                }
            }
        }

    suspend fun createDay(tripId: String, body: CreateDayBody): DayDto =
        authorized<DayResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/days") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.day

    suspend fun deleteDay(tripId: String, dayId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/days/$dayId") {
                withAuth(token)
            }
        }
    }

    suspend fun createStop(tripId: String, body: CreateStopBody): StopDto =
        authorized<StopResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/stops") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.stop

    suspend fun updateStop(tripId: String, stopId: String, body: UpdateStopBody): StopDto =
        authorized<StopResponse> { token, url ->
            httpClient.patch("$url/api/v1/trips/$tripId/stops/$stopId") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.stop

    suspend fun deleteStop(tripId: String, stopId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/stops/$stopId") {
                withAuth(token)
            }
        }
    }

    suspend fun reorderStops(tripId: String, dayId: String?, stopIds: List<String>) {
        authorized<StopListResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/stops/reorder") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(ReorderStopsBody(dayId = dayId, stopIds = stopIds))
            }
        }
    }

    suspend fun createBooking(tripId: String, body: CreateBookingBody): BookingDto =
        authorized<BookingResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/bookings") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.booking

    suspend fun deleteBooking(tripId: String, bookingId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/bookings/$bookingId") {
                withAuth(token)
            }
        }
    }

    suspend fun getExpenseSummary(tripId: String): ExpenseSummaryResponse =
        authorized { token, url ->
            httpClient.get("$url/api/v1/trips/$tripId/expenses/summary") {
                withAuth(token)
            }
        }

    suspend fun createExpense(tripId: String, body: CreateExpenseBody): ExpenseDto =
        authorized<ExpenseResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/expenses") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.expense

    suspend fun deleteExpense(tripId: String, expenseId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/expenses/$expenseId") {
                withAuth(token)
            }
        }
    }

    suspend fun settleSplit(
        tripId: String,
        expenseId: String,
        splitId: String,
        settled: Boolean,
    ): ExpenseSplitDto =
        authorized<ExpenseSplitResponse> { token, url ->
            httpClient.patch("$url/api/v1/trips/$tripId/expenses/$expenseId/splits/$splitId") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(SettleSplitBody(settled = settled))
            }
        }.split

    suspend fun createChecklist(tripId: String, body: CreateChecklistBody): ChecklistDto =
        authorized<ChecklistResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/checklists") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }.checklist

    suspend fun deleteChecklist(tripId: String, checklistId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/checklists/$checklistId") {
                withAuth(token)
            }
        }
    }

    suspend fun createChecklistItem(
        tripId: String,
        checklistId: String,
        label: String,
    ): ChecklistItemDto =
        authorized<ChecklistItemResponse> { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/checklists/$checklistId/items") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreateChecklistItemBody(label = label))
            }
        }.item

    suspend fun updateChecklistItem(
        tripId: String,
        checklistId: String,
        itemId: String,
        checked: Boolean? = null,
        label: String? = null,
    ): ChecklistItemDto =
        authorized<ChecklistItemResponse> { token, url ->
            httpClient.patch("$url/api/v1/trips/$tripId/checklists/$checklistId/items/$itemId") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(UpdateChecklistItemBody(label = label, checked = checked))
            }
        }.item

    suspend fun deleteChecklistItem(tripId: String, checklistId: String, itemId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/trips/$tripId/checklists/$checklistId/items/$itemId") {
                withAuth(token)
            }
        }
    }

    suspend fun searchGeo(
        query: String,
        lat: Double? = null,
        lng: Double? = null,
        limit: Int = 8,
    ): List<GeoPlaceDto> =
        authorized<GeoSearchResponse> { token, url ->
            httpClient.get("$url/api/v1/geo/search") {
                withAuth(token)
                url {
                    parameters.append("q", query)
                    parameters.append("limit", limit.toString())
                    if (lat != null && lng != null) {
                        parameters.append("lat", lat.toString())
                        parameters.append("lng", lng.toString())
                    }
                }
            }
        }.places

    suspend fun reverseGeo(lat: Double, lng: Double): GeoPlaceDto? =
        authorized<GeoReverseResponse> { token, url ->
            httpClient.get("$url/api/v1/geo/reverse") {
                withAuth(token)
                url {
                    parameters.append("lat", lat.toString())
                    parameters.append("lng", lng.toString())
                }
            }
        }.place

    suspend fun computeRoute(waypoints: List<CoordinateDto>, mode: String = "walk"): RouteResponse =
        authorized { token, url ->
            httpClient.post("$url/api/v1/geo/route") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(RouteBody(mode = mode, waypoints = waypoints))
            }
        }

    suspend fun getWeather(
        lat: Double,
        lng: Double,
        startDate: String,
        endDate: String,
    ): WeatherResponse =
        authorized { token, url ->
            httpClient.get("$url/api/v1/geo/weather") {
                withAuth(token)
                url {
                    parameters.append("lat", lat.toString())
                    parameters.append("lng", lng.toString())
                    parameters.append("startDate", startDate.take(10))
                    parameters.append("endDate", endDate.take(10))
                }
            }
        }

    suspend fun optimizeDay(tripId: String, dayId: String): OptimizeDayResponse =
        authorized { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/days/$dayId/optimize") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(OptimizeDayBody(apply = true, fixStart = false, fixEnd = false))
            }
        }

    suspend fun ingest(
        tripId: String,
        text: String,
        dayId: String? = null,
        autoCommit: Boolean = false,
    ): IngestResponse =
        authorized { token, url ->
            httpClient.post("$url/api/v1/trips/$tripId/ingest") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(IngestBody(text = text, dayId = dayId, autoCommit = autoCommit))
            }
        }

    suspend fun getMe(): UserProfile =
        authorized { token, url ->
            httpClient.get("$url/api/v1/auth/me") {
                withAuth(token)
            }
        }

    suspend fun updateProfile(name: String?, homeCurrency: String?): UserProfile {
        val updated: UserProfile = authorized { token, url ->
            httpClient.patch("$url/api/v1/auth/me") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(
                    UpdateProfileBody(
                        name = name?.trim()?.takeIf { it.isNotEmpty() },
                        homeCurrency = homeCurrency?.trim()?.uppercase()?.takeIf { it.length == 3 },
                    ),
                )
            }
        }
        sessionStore.updateCachedUser(updated)
        return updated
    }

    suspend fun changePassword(currentPassword: String, newPassword: String) {
        authorized<OkResponse> { token, url ->
            httpClient.post("$url/api/v1/auth/change-password") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(ChangePasswordBody(currentPassword = currentPassword, newPassword = newPassword))
            }
        }
    }

    suspend fun listApiKeys(): List<ApiKeyDto> =
        authorized<ApiKeyListResponse> { token, url ->
            httpClient.get("$url/api/v1/auth/api-keys") {
                withAuth(token)
            }
        }.apiKeys

    suspend fun createApiKey(name: String, expiresInDays: Int? = null): CreateApiKeyResponse =
        authorized { token, url ->
            httpClient.post("$url/api/v1/auth/api-keys") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreateApiKeyBody(name = name.trim(), expiresInDays = expiresInDays))
            }
        }

    suspend fun revokeApiKey(keyId: String) {
        authorized<OkResponse> { token, url ->
            httpClient.delete("$url/api/v1/auth/api-keys/$keyId") {
                withAuth(token)
            }
        }
    }

    suspend fun getAdminSettings(): AdminSettingsDto =
        authorized { token, url ->
            httpClient.get("$url/api/v1/admin/settings") {
                withAuth(token)
            }
        }

    suspend fun updateAdminSettings(
        instanceName: String?,
        registrationEnabled: Boolean?,
    ): AdminSettingsDto =
        authorized { token, url ->
            httpClient.patch("$url/api/v1/admin/settings") {
                withAuth(token)
                contentType(ContentType.Application.Json)
                setBody(
                    UpdateAdminSettingsBody(
                        instanceName = instanceName?.trim()?.takeIf { it.isNotEmpty() },
                        registrationEnabled = registrationEnabled,
                    ),
                )
            }
        }
}
