package app.meridian.android.core.config

import android.content.Context
import android.content.SharedPreferences
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import app.meridian.android.BuildConfig
import app.meridian.android.core.network.UserProfile
import app.meridian.android.core.util.normalizeServerUrl
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.meridianPrefs: DataStore<Preferences> by preferencesDataStore(name = "meridian_settings")

data class SessionState(
    val serverUrl: String = BuildConfig.DEFAULT_SERVER_URL,
    val user: UserProfile? = null,
    val isAuthenticated: Boolean = false,
    val darkTheme: Boolean = false,
    val activeTripId: String? = null,
    val initialized: Boolean = false,
)

class SessionStore(context: Context) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    private object Keys {
        val SERVER_URL = stringPreferencesKey("server_url")
        val USER_JSON = stringPreferencesKey("user_json")
        val DARK_THEME = booleanPreferencesKey("dark_theme")
        val ACTIVE_TRIP_ID = stringPreferencesKey("active_trip_id")
    }

    private val secretPrefs: SharedPreferences by lazy {
        try {
            val masterKey = MasterKey.Builder(appContext)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                appContext,
                "meridian_auth_secrets",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
            )
        } catch (_: Throwable) {
            appContext.getSharedPreferences("meridian_auth_secrets_fallback", Context.MODE_PRIVATE)
        }
    }

    private val _sessionState = MutableStateFlow(SessionState())
    val sessionState: StateFlow<SessionState> = _sessionState.asStateFlow()

    init {
        scope.launch {
            appContext.meridianPrefs.data
                .map { prefs ->
                    val rawServerUrl = prefs[Keys.SERVER_URL]
                    val normalizedUrl = rawServerUrl?.takeIf { it.isNotBlank() }?.let(::normalizeServerUrl)
                        ?: BuildConfig.DEFAULT_SERVER_URL
                    val user = prefs[Keys.USER_JSON]?.let { raw ->
                        runCatching { json.decodeFromString<UserProfile>(raw) }.getOrNull()
                    }
                    val hasAccessToken = !getAccessToken().isNullOrBlank()
                    val hasRefreshToken = !getRefreshToken().isNullOrBlank()
                    SessionState(
                        serverUrl = normalizedUrl,
                        user = user,
                        isAuthenticated = user != null && (hasAccessToken || hasRefreshToken),
                        darkTheme = prefs[Keys.DARK_THEME] ?: false,
                        activeTripId = prefs[Keys.ACTIVE_TRIP_ID],
                        initialized = true,
                    )
                }
                .collect { next ->
                    _sessionState.value = next
                }
        }
    }

    fun getServerUrl(): String = _sessionState.value.serverUrl

    fun getAccessToken(): String? = secretPrefs.getString("access_token", null)

    fun getRefreshToken(): String? = secretPrefs.getString("refresh_token", null)

    suspend fun setServerUrl(url: String) {
        val normalized = normalizeServerUrl(url).ifBlank { BuildConfig.DEFAULT_SERVER_URL }
        appContext.meridianPrefs.edit { prefs ->
            prefs[Keys.SERVER_URL] = normalized
        }
    }

    suspend fun setDarkTheme(dark: Boolean) {
        appContext.meridianPrefs.edit { prefs ->
            prefs[Keys.DARK_THEME] = dark
        }
    }

    suspend fun setActiveTripId(tripId: String?) {
        appContext.meridianPrefs.edit { prefs ->
            if (tripId == null) {
                prefs.remove(Keys.ACTIVE_TRIP_ID)
            } else {
                prefs[Keys.ACTIVE_TRIP_ID] = tripId
            }
        }
    }

    suspend fun saveAuthSession(
        user: UserProfile,
        accessToken: String,
        refreshToken: String,
    ) {
        secretPrefs.edit()
            .putString("access_token", accessToken)
            .putString("refresh_token", refreshToken)
            .apply()

        val encoded = json.encodeToString(user)
        appContext.meridianPrefs.edit { prefs ->
            prefs[Keys.USER_JSON] = encoded
        }
        val current = _sessionState.value
        _sessionState.value = current.copy(
            user = user,
            isAuthenticated = true,
            initialized = true,
        )
    }

    suspend fun updateCachedUser(user: UserProfile) {
        val encoded = json.encodeToString(user)
        appContext.meridianPrefs.edit { prefs ->
            prefs[Keys.USER_JSON] = encoded
        }
        _sessionState.value = _sessionState.value.copy(user = user)
    }

    suspend fun clearSession() {
        secretPrefs.edit()
            .remove("access_token")
            .remove("refresh_token")
            .apply()

        appContext.meridianPrefs.edit { prefs ->
            prefs.remove(Keys.USER_JSON)
            prefs.remove(Keys.ACTIVE_TRIP_ID)
        }
        val current = _sessionState.value
        _sessionState.value = current.copy(
            user = null,
            isAuthenticated = false,
            activeTripId = null,
        )
    }

    suspend fun awaitInitialized(): SessionState {
        if (_sessionState.value.initialized) return _sessionState.value
        return sessionState.first { it.initialized }
    }
}
