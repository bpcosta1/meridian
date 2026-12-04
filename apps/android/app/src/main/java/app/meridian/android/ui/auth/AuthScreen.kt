package app.meridian.android.ui.auth

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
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
import app.meridian.android.core.util.AUTH_HERO_IMAGE_URL
import app.meridian.android.core.util.friendlyErrorMessage
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCircleButton
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import coil.compose.AsyncImage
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
    val heroLiquidState = rememberLiquidState()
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
                    serverTestError = friendlyErrorMessage(err)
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
                submitError = friendlyErrorMessage(err)
            }
            submitting = false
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
        focusedLeadingIconColor = palette.accent,
        unfocusedLeadingIconColor = palette.textMuted,
        focusedTrailingIconColor = palette.textSecondary,
        unfocusedTrailingIconColor = palette.textMuted,
    )

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState()),
        ) {
            Box(modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(316.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .liquefiable(heroLiquidState)
                            .background(
                                Brush.verticalGradient(
                                    colors = listOf(
                                        Color(0xFF0F2233),
                                        Color(0xFF1E3E54),
                                        Color(0xFF0B1622),
                                    ),
                                ),
                            ),
                    ) {
                        AsyncImage(
                            model = AUTH_HERO_IMAGE_URL,
                            contentDescription = "Scenic mountain ridge",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(
                                    Brush.verticalGradient(
                                        colors = listOf(
                                            Color.Black.copy(alpha = 0.42f),
                                            Color.Black.copy(alpha = 0.22f),
                                            Color.Black.copy(alpha = 0.72f),
                                        ),
                                    ),
                                ),
                        )
                    }

                    CompositionLocalProvider(LocalLiquidState provides heroLiquidState) {
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .statusBarsPadding()
                                .padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 40.dp),
                            verticalArrangement = Arrangement.SpaceBetween,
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
                                            modifier = Modifier.size(18.dp),
                                        )
                                        Text(
                                            text = "Meridian",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                    }
                                }

                                LiquidGlassCircleButton(
                                    onClick = onToggleTheme,
                                    icon = if (darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                    contentDescription = if (darkTheme) "Switch to light theme" else "Switch to dark theme",
                                )
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = "Publish your path,\nown your plans",
                                    fontFamily = EditorialSerif,
                                    fontSize = 34.sp,
                                    lineHeight = 38.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                                Text(
                                    text = "Self-hosted trip planning, offline wallet & shared itineraries.",
                                    fontSize = 13.sp,
                                    color = Color.White.copy(alpha = 0.86f),
                                )
                            }
                        }
                    }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 290.dp)
                        .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                        .background(palette.surface)
                        .border(
                            width = 1.dp,
                            color = palette.borderSubtle,
                            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                        )
                        .navigationBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 22.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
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
                                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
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

                        serverMeta?.let { meta ->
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

                        serverTestError?.let { err ->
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
                                    text = err,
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
                                .background(palette.danger.copy(alpha = 0.12f))
                                .border(
                                    width = 1.dp,
                                    color = palette.danger.copy(alpha = 0.40f),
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
                        contentPadding = PaddingValues(vertical = 15.dp),
                    ) {
                        if (submitting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = palette.inkOnPrimary,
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
            .background(palette.background)
            .border(1.dp, palette.borderSubtle, containerShape)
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
            .background(if (selected) palette.inkPrimary else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) palette.inkOnPrimary else palette.textSecondary,
        )
    }
}
