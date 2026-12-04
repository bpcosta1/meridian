package app.meridian.android

import android.app.Application
import android.content.Context
import app.meridian.android.core.config.SessionStore
import app.meridian.android.core.db.MeridianDatabase
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.TripRealtimeClient
import app.meridian.android.core.sync.TripSyncRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.maplibre.android.MapLibre

class AppContainer(context: Context) {
    val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    val sessionStore = SessionStore(context)
    val database = MeridianDatabase.build(context)
    val api = MeridianApi(sessionStore)
    val realtimeClient = TripRealtimeClient(api, sessionStore, appScope)
    val syncRepository = TripSyncRepository(api, database)
}

class MeridianApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        MapLibre.getInstance(this)
        container = AppContainer(this)
    }
}
