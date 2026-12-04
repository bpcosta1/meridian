package app.meridian.android.ui.profile

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.VpnKey
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.config.SessionState
import app.meridian.android.core.network.ApiKeyDto
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.MetaResponse
import app.meridian.android.core.util.formatDateTimeShort
import app.meridian.android.core.util.friendlyErrorMessage
import app.meridian.android.core.util.initialsFromName
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(
    session: SessionState,
    api: MeridianApi,
    lastSyncedAt: String?,
    onToggleDarkTheme: (Boolean) -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onSyncAll: () -> Unit,
    onLogout: () -> Unit,
    onStatusMessage: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()

    val user = session.user
    val isAdmin = user?.instanceRole == "admin"

    var displayName by remember(user?.name) { mutableStateOf(user?.name.orEmpty()) }
    var homeCurrency by remember(user?.homeCurrency) { mutableStateOf(user?.homeCurrency ?: "USD") }
    var savingProfile by remember { mutableStateOf(false) }

    var serverUrlDraft by remember(session.serverUrl) { mutableStateOf(session.serverUrl) }
    var testingServer by remember { mutableStateOf(false) }
    var serverMeta by remember { mutableStateOf<MetaResponse?>(null) }
    var serverTestError by remember { mutableStateOf<String?>(null) }

    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var showCurrentPassword by remember { mutableStateOf(false) }
    var showNewPassword by remember { mutableStateOf(false) }
    var changingPassword by remember { mutableStateOf(false) }
    var passwordError by remember { mutableStateOf<String?>(null) }

    var apiKeys by remember { mutableStateOf<List<ApiKeyDto>>(emptyList()) }
    var loadingKeys by remember { mutableStateOf(false) }
    var newKeyName by remember { mutableStateOf("") }
    var creatingKey by remember { mutableStateOf(false) }
    var oneTimeCreatedToken by remember { mutableStateOf<String?>(null) }
    var keyError by remember { mutableStateOf<String?>(null) }

    var instanceName by remember { mutableStateOf("") }
    var registrationEnabled by remember { mutableStateOf(true) }
    var loadingAdmin by remember { mutableStateOf(false) }
    var savingAdmin by remember { mutableStateOf(false) }
    var adminError by remember { mutableStateOf<String?>(null) }

    fun refreshApiKeys() {
        scope.launch {
            loadingKeys = true
            keyError = null
            runCatching { api.listApiKeys() }
                .onSuccess { apiKeys = it }
                .onFailure { err -> keyError = friendlyErrorMessage(err) }
            loadingKeys = false
        }
    }

    LaunchedEffect(session.isAuthenticated) {
        if (session.isAuthenticated) {
            refreshApiKeys()
        }
    }

    LaunchedEffect(isAdmin, session.isAuthenticated) {
        if (isAdmin && session.isAuthenticated) {
            loadingAdmin = true
            adminError = null
            runCatching { api.getAdminSettings() }
                .onSuccess { settings ->
                    instanceName = settings.instanceName
                    registrationEnabled = settings.registrationEnabled
                }
                .onFailure { err ->
                    adminError = friendlyErrorMessage(err)
                }
            loadingAdmin = false
        }
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.borderSubtle,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
        focusedPlaceholderColor = palette.textMuted,
        unfocusedPlaceholderColor = palette.textMuted,
    )

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background)
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = "ACCOUNT",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 1.2.sp,
                color = palette.accent,
            )
            Text(
                text = "Profile",
                fontFamily = EditorialSerif,
                fontSize = 30.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )
            Text(
                text = "Personal preferences, server connection & access tokens",
                fontSize = 13.sp,
                color = palette.textSecondary,
            )
        }

        EditorialCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 22.dp,
            contentPadding = PaddingValues(16.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .size(52.dp)
                            .clip(CircleShape)
                            .background(palette.accentSurface)
                            .border(1.dp, palette.accent.copy(alpha = 0.55f), CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = initialsFromName(user?.name ?: "Meridian"),
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.accent,
                        )
                    }

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = user?.name ?: "Traveler",
                            fontFamily = EditorialSerif,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (!user?.email.isNullOrBlank()) {
                            Text(
                                text = user?.email.orEmpty(),
                                fontSize = 12.sp,
                                color = palette.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            LiquidGlassBadge(
                                label = user?.homeCurrency ?: "USD",
                                color = palette.accent,
                            )
                            if (!user?.instanceRole.isNullOrBlank()) {
                                LiquidGlassBadge(label = user?.instanceRole.orEmpty())
                            }
                        }
                    }
                }

                HorizontalDivider(color = palette.borderSubtle)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        enabled = !savingProfile,
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Words,
                            imeAction = ImeAction.Next,
                        ),
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = homeCurrency,
                        onValueChange = { input ->
                            homeCurrency = input
                                .filter { it.isLetter() }
                                .uppercase(Locale.US)
                                .take(3)
                        },
                        label = { Text("Currency") },
                        placeholder = { Text("USD") },
                        singleLine = true,
                        enabled = !savingProfile,
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Characters,
                            imeAction = ImeAction.Done,
                        ),
                        modifier = Modifier.weight(0.52f),
                    )
                }

                LiquidGlassButton(
                    onClick = {
                        val trimmedName = displayName.trim()
                        val cleanCurrency = homeCurrency.trim().uppercase(Locale.US).take(3)
                        if (trimmedName.isEmpty()) {
                            onStatusMessage("Display name cannot be empty.")
                            return@LiquidGlassButton
                        }
                        scope.launch {
                            savingProfile = true
                            runCatching {
                                api.updateProfile(
                                    name = trimmedName,
                                    homeCurrency = cleanCurrency.ifEmpty { null },
                                )
                            }.onSuccess {
                                onStatusMessage("Profile updated.")
                            }.onFailure { err ->
                                onStatusMessage(friendlyErrorMessage(err))
                            }
                            savingProfile = false
                        }
                    },
                    enabled = !savingProfile,
                    primary = true,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (savingProfile) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = palette.inkOnPrimary,
                        )
                    }
                    Text(
                        text = "Save Profile",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }

        EditorialCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 22.dp,
            contentPadding = PaddingValues(16.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Appearance",
                    fontFamily = EditorialSerif,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(palette.background)
                        .border(1.dp, palette.borderSubtle, RoundedCornerShape(14.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    AppearanceSegment(
                        label = "Light",
                        icon = Icons.Rounded.LightMode,
                        selected = !session.darkTheme,
                        onClick = { onToggleDarkTheme(false) },
                        modifier = Modifier.weight(1f),
                    )
                    AppearanceSegment(
                        label = "Dark",
                        icon = Icons.Rounded.DarkMode,
                        selected = session.darkTheme,
                        onClick = { onToggleDarkTheme(true) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        EditorialCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 22.dp,
            contentPadding = PaddingValues(16.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Self-Hosted Server",
                    fontFamily = EditorialSerif,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )

                OutlinedTextField(
                    value = serverUrlDraft,
                    onValueChange = {
                        serverUrlDraft = it
                        serverMeta = null
                        serverTestError = null
                    },
                    label = { Text("Server URL") },
                    leadingIcon = {
                        Icon(Icons.Rounded.Dns, contentDescription = null)
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Uri,
                        imeAction = ImeAction.Done,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    LiquidGlassButton(
                        onClick = {
                            val trimmed = serverUrlDraft.trim()
                            if (trimmed.isEmpty()) {
                                serverTestError = "Enter a server URL first."
                                return@LiquidGlassButton
                            }
                            scope.launch {
                                testingServer = true
                                serverTestError = null
                                runCatching { api.getMeta(trimmed) }
                                    .onSuccess { serverMeta = it }
                                    .onFailure { err ->
                                        serverMeta = null
                                        serverTestError = friendlyErrorMessage(err)
                                    }
                                testingServer = false
                            }
                        },
                        enabled = !testingServer,
                        modifier = Modifier.weight(1f),
                    ) {
                        if (testingServer) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(15.dp),
                                strokeWidth = 2.dp,
                                color = palette.accent,
                            )
                        }
                        Text(
                            text = "Test",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }

                    LiquidGlassButton(
                        onClick = {
                            val trimmed = serverUrlDraft.trim()
                            if (trimmed.isNotEmpty()) {
                                onUpdateServerUrl(trimmed)
                                onStatusMessage("Server URL saved.")
                            }
                        },
                        enabled = serverUrlDraft.isNotBlank(),
                        primary = true,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = "Save URL",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                serverMeta?.let { meta ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.CheckCircle,
                            contentDescription = null,
                            tint = palette.success,
                            modifier = Modifier.size(16.dp),
                        )
                        LiquidGlassBadge(
                            label = "${meta.instanceName} - v${meta.version}",
                            color = palette.success,
                        )
                    }
                }

                serverTestError?.let { err ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ErrorOutline,
                            contentDescription = null,
                            tint = palette.danger,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = err,
                            fontSize = 12.sp,
                            color = palette.danger,
                        )
                    }
                }

                HorizontalDivider(color = palette.borderSubtle)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = "Offline Cache & Sync",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                        Text(
                            text = if (lastSyncedAt.isNullOrBlank()) {
                                "Not synced yet"
                            } else {
                                "Last synced ${formatDateTimeShort(lastSyncedAt)}"
                            },
                            fontSize = 12.sp,
                            color = palette.textMuted,
                        )
                    }

                    LiquidGlassButton(
                        onClick = onSyncAll,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Sync,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "Sync All Data",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }

        EditorialCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 22.dp,
            contentPadding = PaddingValues(16.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Security & API Keys",
                    fontFamily = EditorialSerif,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )

                OutlinedTextField(
                    value = currentPassword,
                    onValueChange = {
                        currentPassword = it
                        passwordError = null
                    },
                    label = { Text("Current Password") },
                    leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                    trailingIcon = {
                        IconButton(onClick = { showCurrentPassword = !showCurrentPassword }) {
                            Icon(
                                imageVector = if (showCurrentPassword) {
                                    Icons.Rounded.VisibilityOff
                                } else {
                                    Icons.Rounded.Visibility
                                },
                                contentDescription = "Toggle password visibility",
                            )
                        }
                    },
                    visualTransformation = if (showCurrentPassword) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    singleLine = true,
                    enabled = !changingPassword,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth(),
                )

                OutlinedTextField(
                    value = newPassword,
                    onValueChange = {
                        newPassword = it
                        passwordError = null
                    },
                    label = { Text("New Password") },
                    leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                    trailingIcon = {
                        IconButton(onClick = { showNewPassword = !showNewPassword }) {
                            Icon(
                                imageVector = if (showNewPassword) {
                                    Icons.Rounded.VisibilityOff
                                } else {
                                    Icons.Rounded.Visibility
                                },
                                contentDescription = "Toggle new password visibility",
                            )
                        }
                    },
                    visualTransformation = if (showNewPassword) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    singleLine = true,
                    enabled = !changingPassword,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth(),
                )

                passwordError?.let { err ->
                    Text(
                        text = err,
                        fontSize = 12.sp,
                        color = palette.danger,
                    )
                }

                LiquidGlassButton(
                    onClick = {
                        if (currentPassword.isEmpty() || newPassword.isEmpty()) {
                            passwordError = "Enter both current and new password."
                            return@LiquidGlassButton
                        }
                        scope.launch {
                            changingPassword = true
                            passwordError = null
                            runCatching {
                                api.changePassword(currentPassword, newPassword)
                            }.onSuccess {
                                currentPassword = ""
                                newPassword = ""
                                onStatusMessage("Password changed.")
                            }.onFailure { err ->
                                passwordError = friendlyErrorMessage(err)
                            }
                            changingPassword = false
                        }
                    },
                    enabled = !changingPassword,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (changingPassword) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = palette.accent,
                        )
                    }
                    Text(
                        text = "Change Password",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                HorizontalDivider(color = palette.borderSubtle)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.VpnKey,
                            contentDescription = null,
                            tint = palette.accent,
                            modifier = Modifier.size(17.dp),
                        )
                        Text(
                            text = "Personal API Keys",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                    }

                    IconButton(
                        onClick = { refreshApiKeys() },
                        enabled = !loadingKeys,
                        modifier = Modifier.size(32.dp),
                    ) {
                        if (loadingKeys) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(15.dp),
                                strokeWidth = 2.dp,
                                color = palette.accent,
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = "Refresh API keys",
                                tint = palette.textSecondary,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = newKeyName,
                        onValueChange = { newKeyName = it },
                        label = { Text("New Key Name") },
                        placeholder = { Text("CLI / Shortcut") },
                        singleLine = true,
                        enabled = !creatingKey,
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        modifier = Modifier.weight(1f),
                    )
                    LiquidGlassButton(
                        onClick = {
                            val trimmed = newKeyName.trim()
                            if (trimmed.isEmpty()) {
                                keyError = "Enter a name for the API key."
                                return@LiquidGlassButton
                            }
                            scope.launch {
                                creatingKey = true
                                keyError = null
                                runCatching { api.createApiKey(name = trimmed) }
                                    .onSuccess { created ->
                                        oneTimeCreatedToken = created.token
                                        newKeyName = ""
                                        apiKeys = listOf(created.apiKey) + apiKeys
                                        onStatusMessage("API key created. Copy it now.")
                                    }
                                    .onFailure { err ->
                                        keyError = friendlyErrorMessage(err)
                                    }
                                creatingKey = false
                            }
                        },
                        enabled = !creatingKey,
                        primary = true,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                    ) {
                        if (creatingKey) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(15.dp),
                                strokeWidth = 2.dp,
                                color = palette.inkOnPrimary,
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                        Text(
                            text = "Create",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                oneTimeCreatedToken?.let { token ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(palette.success.copy(alpha = 0.12f))
                            .border(1.dp, palette.success.copy(alpha = 0.4f), RoundedCornerShape(14.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = "Copy your new token now - it will not be shown again.",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.success,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = token,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 12.sp,
                                color = palette.textPrimary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                onClick = {
                                    scope.launch {
                                        clipboard.setClipEntry(
                                            ClipEntry(ClipData.newPlainText("Meridian API Key", token)),
                                        )
                                        onStatusMessage("API token copied to clipboard.")
                                    }
                                },
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ContentCopy,
                                    contentDescription = "Copy API token",
                                    tint = palette.success,
                                )
                            }
                        }
                    }
                }

                keyError?.let { err ->
                    Text(
                        text = err,
                        fontSize = 12.sp,
                        color = palette.danger,
                    )
                }

                if (apiKeys.isEmpty() && !loadingKeys) {
                    Text(
                        text = "No personal API keys created yet.",
                        fontSize = 12.sp,
                        color = palette.textMuted,
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        apiKeys.forEach { key ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(palette.background)
                                    .border(1.dp, palette.borderSubtle, RoundedCornerShape(14.dp))
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp),
                                ) {
                                    Text(
                                        text = key.name,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.textPrimary,
                                    )
                                    Text(
                                        text = "${key.keyPrefix}... - ${
                                            if (key.lastUsedAt.isNullOrBlank()) {
                                                "Never used"
                                            } else {
                                                "Last used ${formatDateTimeShort(key.lastUsedAt)}"
                                            }
                                        }",
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 11.sp,
                                        color = palette.textMuted,
                                    )
                                }

                                IconButton(
                                    onClick = {
                                        scope.launch {
                                            runCatching { api.revokeApiKey(key.id) }
                                                .onSuccess {
                                                    apiKeys = apiKeys.filterNot { it.id == key.id }
                                                    onStatusMessage("API key revoked.")
                                                }
                                                .onFailure { err ->
                                                    keyError = friendlyErrorMessage(err)
                                                }
                                        }
                                    },
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.DeleteOutline,
                                        contentDescription = "Revoke API key",
                                        tint = palette.danger,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (isAdmin) {
            EditorialCard(
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 22.dp,
                contentPadding = PaddingValues(16.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.AdminPanelSettings,
                            contentDescription = null,
                            tint = palette.accent,
                            modifier = Modifier.size(19.dp),
                        )
                        Text(
                            text = "Admin Settings",
                            fontFamily = EditorialSerif,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.textPrimary,
                        )
                    }

                    if (loadingAdmin) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = palette.accent,
                        )
                    } else {
                        OutlinedTextField(
                            value = instanceName,
                            onValueChange = { instanceName = it },
                            label = { Text("Instance Name") },
                            singleLine = true,
                            enabled = !savingAdmin,
                            shape = RoundedCornerShape(14.dp),
                            colors = fieldColors,
                            modifier = Modifier.fillMaxWidth(),
                        )

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(palette.background)
                                .border(1.dp, palette.borderSubtle, RoundedCornerShape(14.dp))
                                .clickable { registrationEnabled = !registrationEnabled }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                Text(
                                    text = "Allow Registration",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = palette.textPrimary,
                                )
                                Text(
                                    text = "Let new users create accounts on this instance",
                                    fontSize = 11.sp,
                                    color = palette.textMuted,
                                )
                            }
                            Switch(
                                checked = registrationEnabled,
                                onCheckedChange = { registrationEnabled = it },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = palette.inkOnPrimary,
                                    checkedTrackColor = palette.accent,
                                ),
                            )
                        }

                        adminError?.let { err ->
                            Text(
                                text = err,
                                fontSize = 12.sp,
                                color = palette.danger,
                            )
                        }

                        LiquidGlassButton(
                            onClick = {
                                scope.launch {
                                    savingAdmin = true
                                    adminError = null
                                    runCatching {
                                        api.updateAdminSettings(
                                            instanceName = instanceName.trim().ifEmpty { null },
                                            registrationEnabled = registrationEnabled,
                                        )
                                    }.onSuccess { updated ->
                                        instanceName = updated.instanceName
                                        registrationEnabled = updated.registrationEnabled
                                        onStatusMessage("Admin settings saved.")
                                    }.onFailure { err ->
                                        adminError = friendlyErrorMessage(err)
                                    }
                                    savingAdmin = false
                                }
                            },
                            enabled = !savingAdmin,
                            primary = true,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            if (savingAdmin) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(15.dp),
                                    strokeWidth = 2.dp,
                                    color = palette.inkOnPrimary,
                                )
                            }
                            Text(
                                text = "Save Admin Settings",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }

        LiquidGlassButton(
            onClick = onLogout,
            danger = true,
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(vertical = 14.dp),
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Rounded.Logout,
                contentDescription = null,
                modifier = Modifier.size(18.dp),
            )
            Text(
                text = "Sign Out",
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }

        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
private fun AppearanceSegment(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(10.dp)
    Row(
        modifier = modifier
            .clip(shape)
            .background(if (selected) palette.inkPrimary else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (selected) palette.inkOnPrimary else palette.textSecondary,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) palette.inkOnPrimary else palette.textSecondary,
        )
    }
}
