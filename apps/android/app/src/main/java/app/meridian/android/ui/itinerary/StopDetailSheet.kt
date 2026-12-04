package app.meridian.android.ui.itinerary

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.network.UpdateStopBody
import app.meridian.android.core.util.STOP_CATEGORIES
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.parseHexColor
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.theme.LocalMeridianColors

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun StopDetailSheet(
    stop: StopDto,
    days: List<DayDto>,
    onDismiss: () -> Unit,
    onSave: (String, UpdateStopBody) -> Unit,
    onDelete: (String) -> Unit,
) {
    val palette = LocalMeridianColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val sortedDays = remember(days) { days.sortedBy { it.dayIndex } }

    var name by remember(stop.id) { mutableStateOf(stop.name) }
    var category by remember(stop.id) { mutableStateOf(stop.category) }
    var selectedDayId by remember(stop.id) { mutableStateOf(stop.dayId) }
    var startTime by remember(stop.id) { mutableStateOf(stop.startTime.orEmpty()) }
    var durationText by remember(stop.id) { mutableStateOf(stop.durationMinutes?.toString().orEmpty()) }
    var notes by remember(stop.id) { mutableStateOf(stop.notes.orEmpty()) }
    var url by remember(stop.id) { mutableStateOf(stop.url.orEmpty()) }
    var phone by remember(stop.id) { mutableStateOf(stop.phone.orEmpty()) }
    var visited by remember(stop.id) { mutableStateOf(stop.visited) }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        focusedContainerColor = palette.glassCardTint,
        unfocusedContainerColor = palette.glassCardTint,
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.glassBorder,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
        cursorColor = palette.accent,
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
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Stop Details",
                    color = palette.textPrimary,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                )
                if (!stop.address.isNullOrBlank()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Place,
                            contentDescription = null,
                            tint = palette.textMuted,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = stop.address,
                            color = palette.textMuted,
                            fontSize = 12.sp,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Name") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Category",
                    color = palette.textSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    STOP_CATEGORIES.forEach { (key, label) ->
                        val isSelected = category == key
                        FilterChip(
                            selected = isSelected,
                            onClick = { category = key },
                            label = {
                                Text(
                                    text = label,
                                    fontSize = 12.sp,
                                    fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = palette.glassCardTint,
                                labelColor = palette.textSecondary,
                                selectedContainerColor = palette.accentSurface,
                                selectedLabelColor = palette.accent,
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = isSelected,
                                borderColor = palette.glassBorder,
                                selectedBorderColor = palette.accent,
                            ),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Assigned Day",
                    color = palette.textSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    val inboxSelected = selectedDayId == null
                    FilterChip(
                        selected = inboxSelected,
                        onClick = { selectedDayId = null },
                        label = {
                            Text(
                                text = "Inbox",
                                fontSize = 12.sp,
                                fontWeight = if (inboxSelected) FontWeight.SemiBold else FontWeight.Normal,
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            containerColor = palette.glassCardTint,
                            labelColor = palette.textSecondary,
                            selectedContainerColor = palette.accentSurface,
                            selectedLabelColor = palette.accent,
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = inboxSelected,
                            borderColor = palette.glassBorder,
                            selectedBorderColor = palette.accent,
                        ),
                    )

                    sortedDays.forEach { day ->
                        val isSelected = selectedDayId == day.id
                        val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                        val chipLabel = if (!day.title.isNullOrBlank()) {
                            "Day ${day.dayIndex} - ${day.title}"
                        } else {
                            "Day ${day.dayIndex}"
                        }
                        FilterChip(
                            selected = isSelected,
                            onClick = { selectedDayId = day.id },
                            label = {
                                Text(
                                    text = chipLabel,
                                    fontSize = 12.sp,
                                    fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = palette.glassCardTint,
                                labelColor = palette.textSecondary,
                                selectedContainerColor = dayColor.copy(alpha = 0.22f),
                                selectedLabelColor = dayColor,
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = isSelected,
                                borderColor = palette.glassBorder,
                                selectedBorderColor = dayColor,
                            ),
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = startTime,
                    onValueChange = { startTime = it },
                    label = { Text("Start time") },
                    placeholder = { Text("09:30", color = palette.textMuted) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = durationText,
                    onValueChange = { input ->
                        durationText = input.filter { it.isDigit() }
                    },
                    label = { Text("Duration (min)") },
                    placeholder = { Text("60", color = palette.textMuted) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
            }

            OutlinedTextField(
                value = notes,
                onValueChange = { notes = it },
                label = { Text("Notes") },
                minLines = 2,
                maxLines = 4,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = url,
                onValueChange = { url = it },
                label = { Text("Website URL") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it },
                label = { Text("Phone") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            HorizontalDivider(color = palette.glassBorder)

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Visited",
                        color = palette.textPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "Mark this stop as completed",
                        color = palette.textMuted,
                        fontSize = 12.sp,
                    )
                }
                Switch(
                    checked = visited,
                    onCheckedChange = { visited = it },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = if (palette.isDark) Color(0xFF04131F) else Color.White,
                        checkedTrackColor = palette.success,
                        uncheckedThumbColor = palette.textMuted,
                        uncheckedTrackColor = palette.glassCardTint,
                        uncheckedBorderColor = palette.glassBorder,
                    ),
                )
            }

            Spacer(modifier = Modifier.height(4.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                LiquidGlassButton(
                    onClick = { onDelete(stop.id) },
                    danger = true,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.DeleteOutline,
                        contentDescription = "Delete stop",
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = "Delete",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                LiquidGlassButton(
                    onClick = {
                        val trimmedName = name.trim()
                        if (trimmedName.isNotEmpty()) {
                            onSave(
                                stop.id,
                                UpdateStopBody(
                                    dayId = selectedDayId,
                                    name = trimmedName,
                                    category = category,
                                    startTime = startTime.trim().ifBlank { null },
                                    durationMinutes = durationText.trim().toIntOrNull(),
                                    notes = notes.trim().ifBlank { null },
                                    url = url.trim().ifBlank { null },
                                    phone = phone.trim().ifBlank { null },
                                    visited = visited,
                                ),
                            )
                        }
                    },
                    enabled = name.trim().isNotEmpty(),
                    primary = true,
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Save,
                        contentDescription = "Save stop",
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = "Save",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}
