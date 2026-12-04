package app.meridian.android.core.network

import app.meridian.android.core.config.SessionStore
import app.meridian.android.core.util.normalizeServerUrl
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject

data class RealtimeConnectionState(
    val connected: Boolean = false,
    val presence: List<PresenceUserDto> = emptyList(),
)

class TripRealtimeClient(
    private val api: MeridianApi,
    private val sessionStore: SessionStore,
    private val scope: CoroutineScope,
) {
    private val _state = MutableStateFlow(RealtimeConnectionState())
    val state: StateFlow<RealtimeConnectionState> = _state.asStateFlow()

    private val _events = MutableSharedFlow<RealtimeEnvelope>(extraBufferCapacity = 32)
    val events: SharedFlow<RealtimeEnvelope> = _events.asSharedFlow()

    private var connectionJob: Job? = null
    private var activeTripId: String? = null

    fun connect(tripId: String?) {
        if (tripId == null) {
            disconnect()
            return
        }
        if (activeTripId == tripId && connectionJob?.isActive == true) {
            return
        }
        disconnect()
        activeTripId = tripId

        connectionJob = scope.launch {
            val backoffsMs = longArrayOf(1_000L, 2_000L, 5_000L, 15_000L)
            var attempt = 0

            while (currentCoroutineContext().isActive && activeTripId == tripId) {
                val accessToken = sessionStore.getAccessToken()
                val baseHttp = normalizeServerUrl(sessionStore.getServerUrl())
                if (accessToken.isNullOrBlank() || baseHttp.isBlank()) {
                    _state.value = RealtimeConnectionState(connected = false, presence = emptyList())
                    delay(3_000L)
                    continue
                }

                val wsBase = when {
                    baseHttp.startsWith("https://") -> "wss://" + baseHttp.removePrefix("https://")
                    baseHttp.startsWith("http://") -> "ws://" + baseHttp.removePrefix("http://")
                    else -> "wss://$baseHttp"
                }
                val wsUrl = "$wsBase/ws/trips/$tripId?token=$accessToken"

                try {
                    api.httpClient.webSocket(wsUrl) {
                        attempt = 0
                        _state.value = _state.value.copy(connected = true)

                        for (frame in incoming) {
                            if (frame is Frame.Text) {
                                handleMessage(frame.readText())
                            }
                        }
                    }
                } catch (_: Throwable) {
                    // Connection lost or unavailable; retry with backoff below.
                }

                _state.value = RealtimeConnectionState(connected = false, presence = emptyList())
                if (!currentCoroutineContext().isActive || activeTripId != tripId) break
                val delayMs = backoffsMs[attempt.coerceAtMost(backoffsMs.lastIndex)]
                attempt++
                delay(delayMs)
            }
        }
    }

    fun disconnect() {
        activeTripId = null
        connectionJob?.cancel()
        connectionJob = null
        _state.value = RealtimeConnectionState(connected = false, presence = emptyList())
    }

    private fun handleMessage(raw: String) {
        val envelope = runCatching {
            api.json.decodeFromString<RealtimeEnvelope>(raw)
        }.getOrNull() ?: return

        val payloadObj = envelope.payload?.let { runCatching { it.jsonObject }.getOrNull() }
        when (envelope.type) {
            "presence.state" -> {
                val usersEl = payloadObj?.get("users") as? JsonArray
                if (usersEl != null) {
                    val users = usersEl.mapNotNull { el ->
                        runCatching { api.json.decodeFromJsonElement<PresenceUserDto>(el) }.getOrNull()
                    }
                    _state.value = _state.value.copy(presence = users)
                }
            }
            "presence.joined" -> {
                val user = envelope.payload?.let {
                    runCatching { api.json.decodeFromJsonElement<PresenceUserDto>(it) }.getOrNull()
                }
                if (user != null && user.clientId.isNotBlank()) {
                    val updated = _state.value.presence.filterNot { it.clientId == user.clientId } + user
                    _state.value = _state.value.copy(presence = updated)
                }
            }
            "presence.left" -> {
                val user = envelope.payload?.let {
                    runCatching { api.json.decodeFromJsonElement<PresenceUserDto>(it) }.getOrNull()
                }
                if (user != null && user.clientId.isNotBlank()) {
                    val updated = _state.value.presence.filterNot { it.clientId == user.clientId }
                    _state.value = _state.value.copy(presence = updated)
                }
            }
            else -> {
                _events.tryEmit(envelope)
            }
        }
    }
}
