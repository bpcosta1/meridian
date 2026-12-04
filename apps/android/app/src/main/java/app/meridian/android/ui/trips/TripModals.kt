package app.meridian.android.ui.trips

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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.config.SessionState
import app.meridian.android.core.network.TripCreateBody
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.formatDateTimeShort
import app.meridian.android.core.util.initialsFromName
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCard
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun TripSwitcherSheet(
    trips: List<TripListItemDto>,
    activeTripId: String?,
    onSelectTrip: (String) -> Unit,
    onDuplicateTrip: (String) -> Unit,
    onOpenCreateTrip: () -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = palette.surfaceElevated,
        contentColor = palette.textPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Switch Trip",
                    fontSize = 19.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )

                LiquidGlassButton(
                    onClick = onOpenCreateTrip,
                    primary = true,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "New Trip",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            if (trips.isEmpty()) {
                LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Explore,
                            contentDescription = null,
                            tint = palette.textMuted,
                            modifier = Modifier.size(28.dp),
                        )
                        Text(
                            text = "No trips yet",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                        Text(
                            text = "Create your first trip to start planning.",
                            fontSize = 12.sp,
                            color = palette.textMuted,
                        )
                    }
                }
            } else {
                trips.forEach { trip ->
                    val isActive = trip.id == activeTripId
                    val startLabel = formatDateShort(trip.startDate)
                    val endLabel = formatDateShort(trip.endDate)
                    val dateRange = when {
                        startLabel.isNotEmpty() && endLabel.isNotEmpty() -> "$startLabel - $endLabel"
                        startLabel.isNotEmpty() -> startLabel
                        else -> ""
                    }

                    LiquidGlassCard(
                        modifier = Modifier.fillMaxWidth(),
                        selected = isActive,
                        onClick = { onSelectTrip(trip.id) },
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Text(
                                        text = trip.title,
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    if (isActive) {
                                        LiquidGlassBadge(
                                            label = "Active",
                                            color = palette.accent,
                                        )
                                    }
                                }

                                val subtitleText = listOfNotNull(
                                    trip.destination?.takeIf { it.isNotBlank() },
                                    dateRange.takeIf { it.isNotEmpty() },
                                ).joinToString(" - ")

                                if (subtitleText.isNotEmpty()) {
                                    Text(
                                        text = subtitleText,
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
                                        label = "${trip.dayCount} day${if (trip.dayCount == 1) "" else "s"}",
                                    )
                                    LiquidGlassBadge(
                                        label = "${trip.stopCount} stop${if (trip.stopCount == 1) "" else "s"}",
                                    )
                                    LiquidGlassBadge(
                                        label = trip.role,
                                        color = palette.success,
                                    )
                                }
                            }

                            IconButton(
                                onClick = { onDuplicateTrip(trip.id) },
                                modifier = Modifier.size(36.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ContentCopy,
                                    contentDescription = "Duplicate trip",
                                    tint = palette.textSecondary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateTripSheet(
    defaultCurrency: String,
    initialTitle: String = "",
    initialDestination: String = "",
    initialCenterLat: Double? = null,
    initialCenterLng: Double? = null,
    onCreateTrip: suspend (TripCreateBody) -> Result<Unit>,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember(initialTitle) { mutableStateOf(initialTitle) }
    var destination by remember(initialDestination) { mutableStateOf(initialDestination) }
    var subtitle by remember { mutableStateOf("") }
    var startDate by remember { mutableStateOf("") }
    var endDate by remember { mutableStateOf("") }
    var currency by remember(defaultCurrency) {
        mutableStateOf(defaultCurrency.ifBlank { "USD" }.uppercase(Locale.US))
    }
    var budgetDecimal by remember { mutableStateOf("") }
    var submitting by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.borderSubtle,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
    )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = palette.surfaceElevated,
        contentColor = palette.textPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "Create Trip",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Trip Title *") },
                placeholder = { Text("Autumn in Japan") },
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

            OutlinedTextField(
                value = destination,
                onValueChange = { destination = it },
                label = { Text("Destination") },
                placeholder = { Text("Tokyo & Kyoto") },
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

            OutlinedTextField(
                value = subtitle,
                onValueChange = { subtitle = it },
                label = { Text("Subtitle") },
                placeholder = { Text("Food, shrines, and day trips") },
                singleLine = true,
                enabled = !submitting,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = startDate,
                    onValueChange = { startDate = it },
                    label = { Text("Start Date") },
                    placeholder = { Text("2026-10-12") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = endDate,
                    onValueChange = { endDate = it },
                    label = { Text("End Date") },
                    placeholder = { Text("2026-10-24") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = currency,
                    onValueChange = { input ->
                        currency = input.filter { it.isLetter() }.uppercase(Locale.US).take(3)
                    },
                    label = { Text("Currency") },
                    placeholder = { Text("USD") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(0.65f),
                )
                OutlinedTextField(
                    value = budgetDecimal,
                    onValueChange = { budgetDecimal = it },
                    label = { Text("Budget (Optional)") },
                    placeholder = { Text("2500.00") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Decimal,
                        imeAction = ImeAction.Done,
                    ),
                    modifier = Modifier.weight(1f),
                )
            }

            if (errorMessage != null) {
                Text(
                    text = errorMessage.orEmpty(),
                    fontSize = 12.sp,
                    color = palette.danger,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                LiquidGlassButton(
                    onClick = onDismiss,
                    enabled = !submitting,
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Cancel", fontWeight = FontWeight.Medium)
                }

                LiquidGlassButton(
                    onClick = {
                        val trimmedTitle = title.trim()
                        if (trimmedTitle.isEmpty()) {
                            errorMessage = "Trip title is required."
                            return@LiquidGlassButton
                        }
                        val parsedBudgetCents = budgetDecimal.trim().let { raw ->
                            if (raw.isEmpty()) null
                            else {
                                val parsed = raw.toDoubleOrNull()
                                if (parsed == null || parsed < 0.0) {
                                    errorMessage = "Enter a valid non-negative budget."
                                    return@LiquidGlassButton
                                }
                                (parsed * 100.0).roundToInt()
                            }
                        }

                        scope.launch {
                            submitting = true
                            errorMessage = null
                            val result = onCreateTrip(
                                TripCreateBody(
                                    title = trimmedTitle,
                                    subtitle = subtitle.trim().ifEmpty { null },
                                    destination = destination.trim().ifEmpty { null },
                                    startDate = startDate.trim().ifEmpty { null },
                                    endDate = endDate.trim().ifEmpty { null },
                                    currency = currency.trim().uppercase(Locale.US).ifEmpty {
                                        defaultCurrency.ifBlank { "USD" }
                                    },
                                    centerLat = initialCenterLat,
                                    centerLng = initialCenterLng,
                                    budgetCents = parsedBudgetCents,
                                ),
                            )
                            submitting = false
                            result.onSuccess {
                                onDismiss()
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Failed to create trip"
                            }
                        }
                    },
                    enabled = !submitting,
                    primary = true,
                    modifier = Modifier.weight(1f),
                ) {
                    if (submitting) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = palette.inkOnPrimary,
                        )
                    }
                    Text("Create Trip", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AccountSettingsSheet(
    session: SessionState,
    lastSyncedAt: String?,
    onSyncNow: () -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onToggleDarkTheme: (Boolean) -> Unit,
    onLogout: () -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var serverUrlDraft by remember(session.serverUrl) { mutableStateOf(session.serverUrl) }
    var savedUrlFeedback by remember { mutableStateOf(false) }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.borderSubtle,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
    )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = palette.surfaceElevated,
        contentColor = palette.textPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "Account & Settings",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )

            session.user?.let { user ->
                LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(palette.accentSurface)
                                .border(1.dp, palette.accent.copy(alpha = 0.6f), CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = initialsFromName(user.name),
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Bold,
                                color = palette.accent,
                            )
                        }

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            Text(
                                text = user.name,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.textPrimary,
                            )
                            Text(
                                text = user.email,
                                fontSize = 12.sp,
                                color = palette.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                LiquidGlassBadge(
                                    label = user.homeCurrency,
                                    color = palette.accent,
                                )
                                if (user.instanceRole.isNotBlank()) {
                                    LiquidGlassBadge(label = user.instanceRole)
                                }
                            }
                        }
                    }
                }
            }

            LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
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
                            text = "Trip Sync",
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
                        onClick = onSyncNow,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Sync,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "Sync Now",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = serverUrlDraft,
                        onValueChange = {
                            serverUrlDraft = it
                            savedUrlFeedback = false
                        },
                        label = { Text("Server URL") },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Uri,
                            imeAction = ImeAction.Done,
                        ),
                        modifier = Modifier.weight(1f),
                    )

                    LiquidGlassButton(
                        onClick = {
                            val trimmed = serverUrlDraft.trim()
                            if (trimmed.isNotEmpty()) {
                                onUpdateServerUrl(trimmed)
                                savedUrlFeedback = true
                            }
                        },
                        enabled = serverUrlDraft.isNotBlank(),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                    ) {
                        if (savedUrlFeedback) {
                            Icon(
                                imageVector = Icons.Rounded.Check,
                                contentDescription = null,
                                tint = palette.success,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                        Text(
                            text = if (savedUrlFeedback) "Saved" else "Save",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(palette.glassCardTint)
                    .border(1.dp, palette.glassBorder, RoundedCornerShape(16.dp))
                    .clickable { onToggleDarkTheme(!session.darkTheme) }
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Dark Theme",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.textPrimary,
                    )
                    Text(
                        text = if (session.darkTheme) "Deep aurora glass" else "Bright frost glass",
                        fontSize = 12.sp,
                        color = palette.textMuted,
                    )
                }
                Switch(
                    checked = session.darkTheme,
                    onCheckedChange = onToggleDarkTheme,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = if (palette.isDark) Color(0xFF04131F) else Color.White,
                        checkedTrackColor = palette.accent,
                    ),
                )
            }

            LiquidGlassButton(
                onClick = onLogout,
                danger = true,
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(vertical = 13.dp),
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

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
