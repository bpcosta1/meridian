package app.meridian.android.ui.lists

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.ChecklistDto
import app.meridian.android.core.network.ChecklistItemDto
import app.meridian.android.core.network.CreateChecklistBody
import app.meridian.android.core.util.CHECKLIST_KINDS
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCard
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ListsTab(
    checklists: List<ChecklistDto>,
    onCreateChecklist: suspend (CreateChecklistBody) -> Result<Unit>,
    onDeleteChecklist: (String) -> Unit,
    onAddItem: (checklistId: String, label: String) -> Unit,
    onToggleItem: (checklistId: String, item: ChecklistItemDto) -> Unit,
    onDeleteItem: (checklistId: String, itemId: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    var showCreateSheet by remember { mutableStateOf(false) }

    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "Lists",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "${checklists.size} checklist${if (checklists.size == 1) "" else "s"}",
                    fontSize = 12.sp,
                    color = palette.textMuted,
                )
            }

            LiquidGlassButton(
                onClick = { showCreateSheet = true },
                primary = true,
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Add,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = "New Checklist",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 2.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (checklists.isEmpty()) {
                item(key = "lists_empty") {
                    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Checklist,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(28.dp),
                            )
                            Text(
                                text = "No checklists yet",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.textPrimary,
                            )
                            Text(
                                text = "Create packing lists or shared trip to-dos.",
                                fontSize = 12.sp,
                                color = palette.textMuted,
                            )
                        }
                    }
                }
            } else {
                items(checklists, key = { it.id }) { checklist ->
                    ChecklistCard(
                        checklist = checklist,
                        onDeleteChecklist = { onDeleteChecklist(checklist.id) },
                        onAddItem = { label -> onAddItem(checklist.id, label) },
                        onToggleItem = { item -> onToggleItem(checklist.id, item) },
                        onDeleteItem = { itemId -> onDeleteItem(checklist.id, itemId) },
                    )
                }
            }
        }
    }

    if (showCreateSheet) {
        NewChecklistSheet(
            onCreateChecklist = onCreateChecklist,
            onDismiss = { showCreateSheet = false },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChecklistCard(
    checklist: ChecklistDto,
    onDeleteChecklist: () -> Unit,
    onAddItem: (String) -> Unit,
    onToggleItem: (ChecklistItemDto) -> Unit,
    onDeleteItem: (String) -> Unit,
) {
    val palette = LocalMeridianColors.current
    var newItemLabel by remember(checklist.id) { mutableStateOf("") }

    val sortedItems = remember(checklist.items) {
        checklist.items.sortedBy { it.position }
    }
    val checkedCount = sortedItems.count { it.checked }
    val totalCount = sortedItems.size

    val kindLabel = CHECKLIST_KINDS.firstOrNull { it.first == checklist.kind }?.second
        ?: checklist.kind.replaceFirstChar { it.uppercaseChar() }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.glassBorder,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedPlaceholderColor = palette.textMuted,
        unfocusedPlaceholderColor = palette.textMuted,
    )

    fun submitQuickAdd() {
        val trimmed = newItemLabel.trim()
        if (trimmed.isNotEmpty()) {
            onAddItem(trimmed)
            newItemLabel = ""
        }
    }

    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = checklist.title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.textPrimary,
                    )

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        LiquidGlassBadge(
                            label = kindLabel,
                            color = palette.accent,
                        )
                        if (checklist.isPersonal) {
                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(palette.warning.copy(alpha = 0.18f))
                                    .border(1.dp, palette.warning.copy(alpha = 0.45f), CircleShape)
                                    .padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Lock,
                                    contentDescription = null,
                                    tint = palette.warning,
                                    modifier = Modifier.size(11.dp),
                                )
                                Text(
                                    text = "Private",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = palette.warning,
                                )
                            }
                        }
                        LiquidGlassBadge(
                            label = "$checkedCount / $totalCount",
                            color = if (totalCount > 0 && checkedCount == totalCount) {
                                palette.success
                            } else {
                                null
                            },
                        )
                    }
                }

                IconButton(
                    onClick = onDeleteChecklist,
                    modifier = Modifier.size(34.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.DeleteOutline,
                        contentDescription = "Delete checklist",
                        tint = palette.danger,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            if (sortedItems.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    sortedItems.forEach { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { onToggleItem(item) }
                                .padding(end = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(
                                checked = item.checked,
                                onCheckedChange = { onToggleItem(item) },
                                colors = CheckboxDefaults.colors(
                                    checkedColor = palette.accent,
                                    uncheckedColor = palette.textMuted,
                                    checkmarkColor = if (palette.isDark) Color(0xFF04131F) else Color.White,
                                ),
                            )
                            Text(
                                text = item.label,
                                fontSize = 14.sp,
                                color = if (item.checked) palette.textMuted else palette.textPrimary,
                                textDecoration = if (item.checked) {
                                    TextDecoration.LineThrough
                                } else {
                                    TextDecoration.None
                                },
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                onClick = { onDeleteItem(item.id) },
                                modifier = Modifier.size(30.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = "Delete item",
                                    tint = palette.textMuted,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = newItemLabel,
                    onValueChange = { newItemLabel = it },
                    placeholder = { Text("Add item...") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Sentences,
                        imeAction = ImeAction.Done,
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { submitQuickAdd() },
                    ),
                    modifier = Modifier.weight(1f),
                )

                LiquidGlassButton(
                    onClick = { submitQuickAdd() },
                    enabled = newItemLabel.isNotBlank(),
                    primary = newItemLabel.isNotBlank(),
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(12.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = "Add checklist item",
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun NewChecklistSheet(
    onCreateChecklist: suspend (CreateChecklistBody) -> Result<Unit>,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(CHECKLIST_KINDS.first().first) }
    var isPersonal by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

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
            Text(
                text = "New Checklist",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Title *") },
                placeholder = { Text("Carry-on Packing") },
                singleLine = true,
                enabled = !submitting,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Sentences,
                    imeAction = ImeAction.Done,
                ),
                modifier = Modifier.fillMaxWidth(),
            )

            Text(
                text = "Kind",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = palette.textMuted,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CHECKLIST_KINDS.forEach { (key, label) ->
                    val selected = kind == key
                    Box(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(if (selected) palette.accentSurface else palette.glassCardTint)
                            .border(
                                width = 1.dp,
                                color = if (selected) palette.accent.copy(alpha = 0.85f) else palette.glassBorder,
                                shape = CircleShape,
                            )
                            .clickable { kind = key }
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
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(palette.glassCardTint)
                    .border(1.dp, palette.glassBorder, RoundedCornerShape(14.dp))
                    .clickable { isPersonal = !isPersonal }
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Personal (only visible to you)",
                    fontSize = 14.sp,
                    color = palette.textPrimary,
                    modifier = Modifier.weight(1f),
                )
                Switch(
                    checked = isPersonal,
                    onCheckedChange = { isPersonal = it },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = if (palette.isDark) Color(0xFF04131F) else Color.White,
                        checkedTrackColor = palette.accent,
                    ),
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
                        val trimmed = title.trim()
                        if (trimmed.isEmpty()) {
                            errorMessage = "Checklist title is required."
                            return@LiquidGlassButton
                        }
                        scope.launch {
                            submitting = true
                            errorMessage = null
                            val result = onCreateChecklist(
                                CreateChecklistBody(
                                    title = trimmed,
                                    kind = kind,
                                    isPersonal = isPersonal,
                                ),
                            )
                            submitting = false
                            result.onSuccess {
                                onDismiss()
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Failed to create checklist"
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
                            color = if (palette.isDark) Color(0xFF04131F) else Color.White,
                        )
                    }
                    Text("Create", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
