package app.meridian.android.ui.ingest

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.DraftBookingDto
import app.meridian.android.core.network.DraftStopDto
import app.meridian.android.core.network.IngestResponse
import app.meridian.android.core.util.bookingTypeLabel
import app.meridian.android.core.util.formatDateTimeShort
import app.meridian.android.core.util.formatMoney
import app.meridian.android.core.util.stopCategoryLabel
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCard
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SmartIngestSheet(
    days: List<DayDto>,
    defaultDayId: String?,
    onPreview: suspend (text: String, dayId: String?) -> Result<IngestResponse>,
    onCommit: suspend (text: String, dayId: String?) -> Result<IngestResponse>,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()
    val clipboardManager = LocalClipboardManager.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var text by remember { mutableStateOf("") }
    var selectedDayId by remember(defaultDayId) { mutableStateOf(defaultDayId) }
    var previewing by remember { mutableStateOf(false) }
    var committing by remember { mutableStateOf(false) }
    var previewResponse by remember { mutableStateOf<IngestResponse?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val orderedDays = remember(days) { days.sortedBy { it.dayIndex } }
    val busy = previewing || committing

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.glassBorder,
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = palette.accent,
                        modifier = Modifier.size(20.dp),
                    )
                    Text(
                        text = "Paste Anything",
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.textPrimary,
                    )
                }

                LiquidGlassButton(
                    onClick = {
                        val clip = clipboardManager.getText()?.text.orEmpty()
                        if (clip.isNotBlank()) {
                            text = clip
                            previewResponse = null
                            errorMessage = null
                        }
                    },
                    enabled = !busy,
                    shape = CircleShape,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ContentPaste,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp),
                    )
                    Text("Paste", fontSize = 12.sp, fontWeight = FontWeight.Medium)
                }
            }

            Text(
                text = "Paste booking emails, Google Maps links, or notes.",
                fontSize = 13.sp,
                color = palette.textSecondary,
            )

            OutlinedTextField(
                value = text,
                onValueChange = {
                    text = it
                    previewResponse = null
                    errorMessage = null
                },
                label = { Text("Content") },
                placeholder = { Text("Confirmation #XYZ789, https://maps.google.com/..., or itinerary text") },
                minLines = 4,
                maxLines = 8,
                enabled = !busy,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            Text(
                text = "Target Day",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = palette.textMuted,
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IngestDayChip(
                    label = "Inbox",
                    selected = selectedDayId == null,
                    onClick = { selectedDayId = null },
                )
                orderedDays.forEach { day ->
                    val label = if (!day.title.isNullOrBlank()) {
                        "Day ${day.dayIndex + 1}: ${day.title}"
                    } else {
                        "Day ${day.dayIndex + 1}"
                    }
                    IngestDayChip(
                        label = label,
                        selected = selectedDayId == day.id,
                        onClick = { selectedDayId = day.id },
                    )
                }
            }

            if (errorMessage != null) {
                Text(
                    text = errorMessage.orEmpty(),
                    fontSize = 12.sp,
                    color = palette.danger,
                )
            }

            if (previewResponse != null) {
                val preview = previewResponse!!
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Preview",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                        LiquidGlassBadge(
                            label = preview.source,
                            color = palette.accent,
                        )
                    }

                    if (preview.stops.isEmpty() && preview.bookings.isEmpty()) {
                        LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "No stops or bookings extracted from this text yet.",
                                fontSize = 13.sp,
                                color = palette.textMuted,
                            )
                        }
                    } else {
                        preview.stops.forEach { stop ->
                            DraftStopPreviewCard(stop = stop)
                        }
                        preview.bookings.forEach { booking ->
                            DraftBookingPreviewCard(booking = booking)
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                LiquidGlassButton(
                    onClick = {
                        val trimmed = text.trim()
                        if (trimmed.isEmpty()) {
                            errorMessage = "Paste some text first."
                            return@LiquidGlassButton
                        }
                        scope.launch {
                            previewing = true
                            errorMessage = null
                            val result = onPreview(trimmed, selectedDayId)
                            previewing = false
                            result.onSuccess { res ->
                                previewResponse = res
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Preview failed"
                            }
                        }
                    },
                    enabled = !busy && text.isNotBlank(),
                    modifier = Modifier.weight(1f),
                ) {
                    if (previewing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = palette.accent,
                        )
                    }
                    Text("Preview", fontWeight = FontWeight.SemiBold)
                }

                LiquidGlassButton(
                    onClick = {
                        val trimmed = text.trim()
                        if (trimmed.isEmpty()) {
                            errorMessage = "Paste some text first."
                            return@LiquidGlassButton
                        }
                        scope.launch {
                            committing = true
                            errorMessage = null
                            val result = onCommit(trimmed, selectedDayId)
                            committing = false
                            result.onSuccess {
                                onDismiss()
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Failed to add to trip"
                            }
                        }
                    },
                    enabled = !busy && text.isNotBlank(),
                    primary = true,
                    modifier = Modifier.weight(1f),
                ) {
                    if (committing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = if (palette.isDark) Color(0xFF04131F) else Color.White,
                        )
                    }
                    Text("Add to Trip", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun DraftStopPreviewCard(stop: DraftStopDto) {
    val palette = LocalMeridianColors.current
    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.LocationOn,
                    contentDescription = null,
                    tint = palette.accent,
                    modifier = Modifier.size(16.dp),
                )
                LiquidGlassBadge(
                    label = stopCategoryLabel(stop.category),
                    color = palette.accent,
                )
                Text(
                    text = "Stop",
                    fontSize = 11.sp,
                    color = palette.textMuted,
                )
            }
            Text(
                text = stop.name,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = palette.textPrimary,
            )
            if (!stop.address.isNullOrBlank()) {
                Text(
                    text = stop.address,
                    fontSize = 12.sp,
                    color = palette.textSecondary,
                )
            }
            if (!stop.notes.isNullOrBlank()) {
                Text(
                    text = stop.notes,
                    fontSize = 12.sp,
                    color = palette.textMuted,
                )
            }
        }
    }
}

@Composable
private fun DraftBookingPreviewCard(booking: DraftBookingDto) {
    val palette = LocalMeridianColors.current
    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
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
                        imageVector = Icons.Rounded.ConfirmationNumber,
                        contentDescription = null,
                        tint = palette.success,
                        modifier = Modifier.size(16.dp),
                    )
                    LiquidGlassBadge(
                        label = bookingTypeLabel(booking.type),
                        color = palette.success,
                    )
                }

                if (booking.priceCents != null) {
                    Text(
                        text = formatMoney(
                            booking.priceCents,
                            booking.currency?.takeIf { it.isNotBlank() } ?: "USD",
                        ),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.textPrimary,
                    )
                }
            }

            Text(
                text = booking.title,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = palette.textPrimary,
            )

            val details = listOfNotNull(
                booking.provider?.takeIf { it.isNotBlank() },
                booking.confirmationCode?.takeIf { it.isNotBlank() }?.let { "Code: $it" },
                booking.startsAt?.let { formatDateTimeShort(it) }?.takeIf { it.isNotBlank() },
            ).joinToString(" - ")

            if (details.isNotEmpty()) {
                Text(
                    text = details,
                    fontSize = 12.sp,
                    color = palette.textSecondary,
                )
            }
        }
    }
}

@Composable
private fun IngestDayChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    Box(
        modifier = Modifier
            .clip(CircleShape)
            .background(if (selected) palette.accentSurface else palette.glassCardTint)
            .border(
                width = 1.dp,
                color = if (selected) palette.accent.copy(alpha = 0.85f) else palette.glassBorder,
                shape = CircleShape,
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 7.dp),
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) palette.accent else palette.textSecondary,
        )
    }
}
