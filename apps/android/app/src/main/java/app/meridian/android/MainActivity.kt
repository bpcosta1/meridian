package app.meridian.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import app.meridian.android.ui.auth.AuthScreen
import app.meridian.android.ui.navigation.MeridianNavHost
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.theme.MeridianTheme
import app.meridian.android.ui.workspace.TripWorkspaceViewModel
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as MeridianApp).container

        setContent {
            val session by container.sessionStore.sessionState.collectAsState()
            val scope = rememberCoroutineScope()

            MeridianTheme(darkTheme = session.darkTheme) {
                val palette = LocalMeridianColors.current
                when {
                    !session.initialized -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(palette.background),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator(color = palette.accent)
                        }
                    }

                    !session.isAuthenticated -> {
                        AuthScreen(
                            api = container.api,
                            initialServerUrl = session.serverUrl,
                            darkTheme = session.darkTheme,
                            onToggleTheme = {
                                scope.launch {
                                    container.sessionStore.setDarkTheme(!session.darkTheme)
                                }
                            },
                        )
                    }

                    else -> {
                        val vm: TripWorkspaceViewModel = viewModel(
                            factory = TripWorkspaceViewModel.Factory(container),
                        )
                        MeridianNavHost(
                            viewModel = vm,
                            api = container.api,
                        )
                    }
                }
            }
        }
    }
}
