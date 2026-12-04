package app.meridian.android.ui.auth

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.MetaResponse
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassPanel
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.theme.LocalMeridianColors
import io.github.fletchmckee.liquid.liquefiable
import io.github.fletchmckee.liquid.rememberLiquidState
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun AuthScreen(
    api: MeridianApi,
    initialServerUrl: String,
    darkTheme: Boolean,
    onToggleTheme: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val liquidState = rememberLiquidState()
    val scope = rememberCoroutineScope()

    var serverUrl by remember(initialServerUrl) { mutableStateOf(initialServerUrl) }
    var isRegisterMode by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var homeCurrency by remember { mutableStateOf("USD") }

    var testingServer by remember { mutableStateOf(false) }
    var serverMeta by remember { mutableStateOf<MetaResponse?>(null) }
    var serverTestError by remember { mutableStateOf<String?>(null) }

    var submitting by remember { mutableStateOf(false) }
    var submitError by remember { mutableStateOf<String?>(null) }

    val registrationAllowed = serverMeta?.features?.registrationEnabled != false

    fun testConnection() {
        val trimmedUrl = serverUrl.trim()
        if (trimmedUrl.isEmpty()) {
            serverTestError = "Enter a server URL first."
            serverMeta = null
            return
        }
        scope.launch {
            testingServer = true
            serverTestError = null
            runCatching { api.getMeta(trimmedUrl) }
                .onSuccess { meta ->
                    serverMeta = meta
                    if (!meta.features.registrationEnabled) {
                        isRegisterMode = false
                    }
                }
                .onFailure { err ->
                    serverMeta = null
                    serverTestError = err.message ?: "Unable to connect to server"
                }
            testingServer = false
        }
    }

    fun submitAuth() {
        val trimmedUrl = serverUrl.trim()
        val trimmedEmail = email.trim()
        val trimmedName = name.trim()
        if (trimmedUrl.isEmpty()) {
            submitError = "Server URL is required."
            return
        }
        if (isRegisterMode && trimmedName.isEmpty()) {
            submitError = "Please enter your name."
            return
        }
        if (trimmedEmail.isEmpty()) {
            submitError = "Email is required."
            return
        }
        if (password.isEmpty()) {
            submitError = "Password is required."
            return
        }

        val normalizedCurrency = homeCurrency
            .trim()
            .uppercase(Locale.US)
            .take(3)
            .ifBlank { "USD" }

        scope.launch {
            submitting = true
            submitError = null
            runCatching {
                if (isRegisterMode && registrationAllowed) {
                    api.register(
                        serverUrl = trimmedUrl,
                        name = trimmedName,
                        email = trimmedEmail,
                        password = password,
                        homeCurrency = normalizedCurrency,
                    )
                } else {
                    api.login(
                        serverUrl = trimmedUrl,
                        email = trimmedEmail,
                        password = password,
                    )
                }
            }.onFailure { err ->
                submitError = err.message ?: "Authentication failed"
            }
            submitting = false
        }
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.glassBorder,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
        focusedLeadingIconColor = palette.accent,
        unfocusedLeadingIconColor = palette.textMuted,
        focusedTrailingIconColor = palette.textSecondary,
        unfocusedTrailingIconColor = palette.textMuted,
    )

    CompositionLocalProvider(LocalLiquidState provides liquidState) {
        Box(modifier = modifier.fillMaxSize()) {
            AuroraBackdrop(
                darkTheme = darkTheme,
                modifier = Modifier
                    .fillMaxSize()
                    .liquefiable(liquidState),
            )

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .systemBarsPadding()
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 24.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        LiquidGlassPill(
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Explore,
                                    contentDescription = null,
                                    tint = palette.accent,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = "Meridian",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = palette.textPrimary,
                                )
                            }
                        }

                        LiquidGlassPill(
                            modifier = Modifier
                                .clip(CircleShape)
                                .clickable(onClick = onToggleTheme),
                            contentPadding = PaddingValues(10.dp),
                        ) {
                            Icon(
                                imageVector = if (darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                contentDescription = if (darkTheme) "Switch to light theme" else "Switch to dark theme",
                                tint = palette.textPrimary,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }

                    LiquidGlassPanel(
                        modifier = Modifier.fillMaxWidth(),
                        cornerRadius = 28.dp,
                        strong = true,
                        contentPadding = PaddingValues(22.dp),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = "Meridian",
                                    fontSize = 28.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = palette.textPrimary,
                                )
                                Text(
                                    text = "Map-first trip planning, self-hosted",
                                    fontSize = 14.sp,
                                    color = palette.textSecondary,
                                )
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    OutlinedTextField(
                                        value = serverUrl,
                                        onValueChange = {
                                            serverUrl = it
                                            serverMeta = null
                                            serverTestError = null
                                        },
                                        label = { Text("Server URL") },
                                        placeholder = { Text("http://10.0.2.2:3000") },
                                        leadingIcon = {
                                            Icon(Icons.Rounded.Dns, contentDescription = null)
                                        },
                                        singleLine = true,
                                        enabled = !submitting,
                                        shape = RoundedCornerShape(14.dp),
                                        colors = fieldColors,
                                        keyboardOptions = KeyboardOptions(
                                            keyboardType = KeyboardType.Uri,
                                            imeAction = ImeAction.Next,
                                        ),
                                        modifier = Modifier.weight(1f),
                                    )

                                    LiquidGlassButton(
                                        onClick = { testConnection() },
                                        enabled = !testingServer && !submitting,
                                        shape = CircleShape,
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                                    ) {
                                        if (testingServer) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                strokeWidth = 2.dp,
                                                color = palette.accent,
                                            )
                                        } else {
                                            Text(
                                                text = "Test",
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold,
                                            )
                                        }
                                    }
                                }

                                if (serverMeta != null) {
                                    val meta = serverMeta!!
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.CheckCircle,
                                            contentDescription = null,
                                            tint = palette.success,
                                            modifier = Modifier.size(15.dp),
                                        )
                                        LiquidGlassBadge(
                                            label = "${meta.instanceName} - ${meta.deploymentMode}",
                                            color = palette.success,
                                        )
                                    }
                                }

                                if (serverTestError != null) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ErrorOutline,
                                            contentDescription = null,
                                            tint = palette.danger,
                                            modifier = Modifier.size(15.dp),
                                        )
                                        Text(
                                            text = serverTestError.orEmpty(),
                                            fontSize = 12.sp,
                                            color = palette.danger,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }

                            AuthModeSegmentedControl(
                                isRegisterMode = isRegisterMode,
                                registrationAllowed = registrationAllowed,
                                onSelectMode = { register ->
                                    if (!register || registrationAllowed) {
                                        isRegisterMode = register
                                        submitError = null
                                    }
                                },
                            )

                            if (!registrationAllowed) {
                                Text(
                                    text = "Account registration is disabled on this server.",
                                    fontSize = 12.sp,
                                    color = palette.textMuted,
                                )
                            }

                            AnimatedVisibility(visible = isRegisterMode && registrationAllowed) {
                                OutlinedTextField(
                                    value = name,
                                    onValueChange = { name = it },
                                    label = { Text("Name") },
                                    leadingIcon = {
                                        Icon(Icons.Rounded.Person, contentDescription = null)
                                    },
                                    singleLine = true,
                                    enabled = !submitting,
                                    shape = RoundedCornerShape(14.dp),
                                    colors = fieldColors,
                                    keyboardOptions = KeyboardOptions(
                                        capitalization = KeyboardCapitalization.Words,
                                        imeAction = ImeAction.Next,
                                    ),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                            OutlinedTextField(
                                value = email,
                                onValueChange = { email = it },
                                label = { Text("Email") },
                                leadingIcon = {
                                    Icon(Icons.Rounded.Email, contentDescription = null)
                                },
                                singleLine = true,
                                enabled = !submitting,
                                shape = RoundedCornerShape(14.dp),
                                colors = fieldColors,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Next,
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            )

                            OutlinedTextField(
                                value = password,
                                onValueChange = { password = it },
                                label = { Text("Password") },
                                leadingIcon = {
                                    Icon(Icons.Rounded.Lock, contentDescription = null)
                                },
                                trailingIcon = {
                                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                        Icon(
                                            imageVector = if (passwordVisible) {
                                                Icons.Rounded.VisibilityOff
                                            } else {
                                                Icons.Rounded.Visibility
                                            },
                                            contentDescription = if (passwordVisible) {
                                                "Hide password"
                                            } else {
                                                "Show password"
                                            },
                                        )
                                    }
                                },
                                visualTransformation = if (passwordVisible) {
                                    VisualTransformation.None
                                } else {
                                    PasswordVisualTransformation()
                                },
                                singleLine = true,
                                enabled = !submitting,
                                shape = RoundedCornerShape(14.dp),
                                colors = fieldColors,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Password,
                                    imeAction = if (isRegisterMode && registrationAllowed) {
                                        ImeAction.Next
                                    } else {
                                        ImeAction.Done
                                    },
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = {
                                        if (!isRegisterMode || !registrationAllowed) {
                                            submitAuth()
                                        }
                                    },
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            )

                            AnimatedVisibility(visible = isRegisterMode && registrationAllowed) {
                                OutlinedTextField(
                                    value = homeCurrency,
                                    onValueChange = { input ->
                                        homeCurrency = input
                                            .filter { it.isLetter() }
                                            .uppercase(Locale.US)
                                            .take(3)
                                    },
                                    label = { Text("Home Currency (Optional)") },
                                    placeholder = { Text("USD") },
                                    singleLine = true,
                                    enabled = !submitting,
                                    shape = RoundedCornerShape(14.dp),
                                    colors = fieldColors,
                                    keyboardOptions = KeyboardOptions(
                                        capitalization = KeyboardCapitalization.Characters,
                                        imeAction = ImeAction.Done,
                                    ),
                                    keyboardActions = KeyboardActions(
                                        onDone = { submitAuth() },
                                    ),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                            if (submitError != null) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(palette.danger.copy(alpha = 0.14f))
                                        .border(
                                            width = 1.dp,
                                            color = palette.danger.copy(alpha = 0.45f),
                                            shape = RoundedCornerShape(14.dp),
                                        )
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ErrorOutline,
                                            contentDescription = null,
                                            tint = palette.danger,
                                            modifier = Modifier.size(18.dp),
                                        )
                                        Text(
                                            text = submitError.orEmpty(),
                                            fontSize = 13.sp,
                                            color = palette.danger,
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(2.dp))

                            LiquidGlassButton(
                                onClick = { submitAuth() },
                                enabled = !submitting,
                                primary = true,
                                modifier = Modifier.fillMaxWidth(),
                                contentPadding = PaddingValues(vertical = 14.dp),
                            ) {
                                if (submitting) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = if (palette.isDark) Color(0xFF04131F) else Color.White,
                                    )
                                }
                                Text(
                                    text = if (isRegisterMode && registrationAllowed) {
                                        "Create Account"
                                    } else {
                                        "Sign In"
                                    },
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthModeSegmentedControl(
    isRegisterMode: Boolean,
    registrationAllowed: Boolean,
    onSelectMode: (Boolean) -> Unit,
) {
    val palette = LocalMeridianColors.current
    val containerShape = RoundedCornerShape(14.dp)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(containerShape)
            .background(palette.glassCardTint)
            .border(1.dp, palette.glassBorder, containerShape)
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        SegmentOption(
            label = "Sign In",
            selected = !isRegisterMode,
            onClick = { onSelectMode(false) },
            modifier = Modifier.weight(1f),
        )
        if (registrationAllowed) {
            SegmentOption(
                label = "Create Account",
                selected = isRegisterMode,
                onClick = { onSelectMode(true) },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun SegmentOption(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(10.dp)

    Box(
        modifier = modifier
            .clip(shape)
            .background(if (selected) palette.accentSurface else Color.Transparent)
            .then(
                if (selected) {
                    Modifier.border(1.dp, palette.accent.copy(alpha = 0.65f), shape)
                } else {
                    Modifier
                },
            )
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) palette.accent else palette.textSecondary,
        )
    }
}

@Composable
private fun AuroraBackdrop(
    darkTheme: Boolean,
    modifier: Modifier = Modifier,
) {
    val baseGradient = if (darkTheme) {
        Brush.verticalGradient(
            colors = listOf(
                Color(0xFF050B18),
                Color(0xFF0A162D),
                Color(0xFF06101F),
            ),
        )
    } else {
        Brush.verticalGradient(
            colors = listOf(
                Color(0xFFE7F2FD),
                Color(0xFFF3F8FF),
                Color(0xFFE1EEFA),
            ),
        )
    }

    Box(modifier = modifier.background(baseGradient)) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        if (darkTheme) Color(0x6638BDF8) else Color(0x5538BDF8),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.18f, h * 0.22f),
                    radius = w * 0.72f,
                ),
                center = Offset(w * 0.18f, h * 0.22f),
                radius = w * 0.72f,
            )

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        if (darkTheme) Color(0x558B5CF6) else Color(0x44818CF8),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.86f, h * 0.34f),
                    radius = w * 0.65f,
                ),
                center = Offset(w * 0.86f, h * 0.34f),
                radius = w * 0.65f,
            )

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        if (darkTheme) Color(0x4D2DD4BF) else Color(0x4434D399),
                        Color.Transparent,
                    ),
                    center = Offset(w * 0.45f, h * 0.84f),
                    radius = w * 0.78f,
                ),
                center = Offset(w * 0.45f, h * 0.84f),
                radius = w * 0.78f,
            )
        }
    }
}
