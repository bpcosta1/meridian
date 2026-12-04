package app.meridian.android.ui.wallet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.DirectionsTransit
import androidx.compose.material.icons.rounded.Flight
import androidx.compose.material.icons.rounded.Hotel
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Restaurant
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.BookingDto
import app.meridian.android.core.network.CreateBookingBody
import app.meridian.android.core.util.BOOKING_TYPES
import app.meridian.android.core.util.bookingTypeLabel
import app.meridian.android.core.util.formatDateTimeShort
import app.meridian.android.core.util.formatMoney
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCard
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun WalletTab(
    bookings: List<BookingDto>,
    defaultCurrency: String,
    onCreateBooking: suspend (CreateBookingBody) -> Result<Unit>,
    onDeleteBooking: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    var selectedType by remember { mutableStateOf<String?>(null) }
    var showAddSheet by remember { mutableStateOf(false) }

    val filteredBookings = remember(bookings, selectedType) {
        if (selectedType == null) bookings else bookings.filter { it.type == selectedType }
    }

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
                    text = "Wallet",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "${filteredBookings.size} booking${if (filteredBookings.size == 1) "" else "s"}",
                    fontSize = 12.sp,
                    color = palette.textMuted,
                )
            }

            LiquidGlassButton(
                onClick = { showAddSheet = true },
                primary = true,
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Add,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = "Add Booking",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FilterChipPill(
                label = "All",
                selected = selectedType == null,
                onClick = { selectedType = null },
            )
            BOOKING_TYPES.forEach { (typeKey, typeLabel) ->
                FilterChipPill(
                    label = typeLabel,
                    selected = selectedType == typeKey,
                    onClick = {
                        selectedType = if (selectedType == typeKey) null else typeKey
                    },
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
            if (filteredBookings.isEmpty()) {
                item(key = "wallet_empty") {
                    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ConfirmationNumber,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(28.dp),
                            )
                            Text(
                                text = if (selectedType == null) {
                                    "No bookings saved yet"
                                } else {
                                    "No ${bookingTypeLabel(selectedType.orEmpty())} bookings"
                                },
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.textPrimary,
                            )
                            Text(
                                text = "Add flights, stays, trains, or tickets to keep codes handy offline.",
                                fontSize = 12.sp,
                                color = palette.textMuted,
                            )
                        }
                    }
                }
            } else {
                items(filteredBookings, key = { it.id }) { booking ->
                    BookingCard(
                        booking = booking,
                        defaultCurrency = defaultCurrency,
                        onDelete = { onDeleteBooking(booking.id) },
                    )
                }
            }
        }
    }

    if (showAddSheet) {
        AddBookingSheet(
            defaultCurrency = defaultCurrency,
            onCreateBooking = onCreateBooking,
            onDismiss = { showAddSheet = false },
        )
    }
}

@Composable
private fun BookingCard(
    booking: BookingDto,
    defaultCurrency: String,
    onDelete: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val clipboardManager = LocalClipboardManager.current
    var codeRevealed by remember(booking.id) { mutableStateOf(false) }
    var copiedCode by remember(booking.id) { mutableStateOf(false) }

    val badgeColor = bookingTypeColor(booking.type, palette.accent, palette.success, palette.warning)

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
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = bookingTypeIcon(booking.type),
                        contentDescription = null,
                        tint = badgeColor,
                        modifier = Modifier.size(18.dp),
                    )
                    LiquidGlassBadge(
                        label = bookingTypeLabel(booking.type),
                        color = badgeColor,
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    if (booking.priceCents != null) {
                        Text(
                            text = formatMoney(
                                booking.priceCents,
                                booking.currency?.takeIf { it.isNotBlank() } ?: defaultCurrency,
                            ),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                    }
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(32.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Delete booking",
                            tint = palette.danger,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = booking.title,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.textPrimary,
                )
                if (!booking.provider.isNullOrBlank()) {
                    Text(
                        text = booking.provider,
                        fontSize = 13.sp,
                        color = palette.textSecondary,
                    )
                }
            }

            val startFormatted = formatDateTimeShort(booking.startsAt)
            val endFormatted = formatDateTimeShort(booking.endsAt)
            val timeRange = when {
                startFormatted.isNotEmpty() && endFormatted.isNotEmpty() ->
                    "$startFormatted -> $endFormatted"
                startFormatted.isNotEmpty() -> startFormatted
                endFormatted.isNotEmpty() -> endFormatted
                else -> ""
            }

            if (timeRange.isNotEmpty() || !booking.locationName.isNullOrBlank()) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (timeRange.isNotEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Schedule,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                text = timeRange,
                                fontSize = 12.sp,
                                color = palette.textSecondary,
                            )
                        }
                    }

                    if (!booking.locationName.isNullOrBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.LocationOn,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                text = booking.locationName,
                                fontSize = 12.sp,
                                color = palette.textSecondary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            val confirmation = booking.confirmationCode?.trim().orEmpty()
            if (confirmation.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(palette.surface.copy(alpha = 0.6f))
                        .border(1.dp, palette.glassBorder, RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = if (copiedCode) "Confirmation (Copied)" else "Confirmation",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Medium,
                            color = if (copiedCode) palette.success else palette.textMuted,
                        )
                        Text(
                            text = if (codeRevealed) confirmation else "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = FontFamily.Monospace,
                            color = palette.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = { codeRevealed = !codeRevealed },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(
                                imageVector = if (codeRevealed) {
                                    Icons.Rounded.VisibilityOff
                                } else {
                                    Icons.Rounded.Visibility
                                },
                                contentDescription = if (codeRevealed) "Hide code" else "Reveal code",
                                tint = palette.textSecondary,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        IconButton(
                            onClick = {
                                clipboardManager.setText(AnnotatedString(confirmation))
                                copiedCode = true
                            },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(
                                imageVector = if (copiedCode) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                                contentDescription = "Copy confirmation code",
                                tint = if (copiedCode) palette.success else palette.accent,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }

            if (!booking.notes.isNullOrBlank()) {
                Text(
                    text = booking.notes,
                    fontSize = 12.sp,
                    color = palette.textMuted,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun AddBookingSheet(
    defaultCurrency: String,
    onCreateBooking: suspend (CreateBookingBody) -> Result<Unit>,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var type by remember { mutableStateOf(BOOKING_TYPES.first().first) }
    var title by remember { mutableStateOf("") }
    var provider by remember { mutableStateOf("") }
    var confirmationCode by remember { mutableStateOf("") }
    var startsAt by remember { mutableStateOf("") }
    var locationName by remember { mutableStateOf("") }
    var priceDecimal by remember { mutableStateOf("") }
    var currency by remember(defaultCurrency) {
        mutableStateOf(defaultCurrency.ifBlank { "USD" }.uppercase(Locale.US))
    }
    var notes by remember { mutableStateOf("") }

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
                text = "Add Booking",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )

            Text(
                text = "Type",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = palette.textMuted,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                BOOKING_TYPES.forEach { (key, label) ->
                    FilterChipPill(
                        label = label,
                        selected = type == key,
                        onClick = { type = key },
                    )
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Title *") },
                placeholder = { Text("Flight NH 109 / Hotel Check-in") },
                singleLine = true,
                enabled = !submitting,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Sentences,
                    imeAction = ImeAction.Next,
                ),
                modifier = Modifier.fillMaxWidth(),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = provider,
                    onValueChange = { provider = it },
                    label = { Text("Provider") },
                    placeholder = { Text("ANA, Hilton") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = confirmationCode,
                    onValueChange = { confirmationCode = it },
                    label = { Text("Code") },
                    placeholder = { Text("ABC123") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    modifier = Modifier.weight(1f),
                )
            }

            OutlinedTextField(
                value = startsAt,
                onValueChange = { startsAt = it },
                label = { Text("Starts At (ISO)") },
                placeholder = { Text("2026-06-15T14:30:00Z") },
                singleLine = true,
                enabled = !submitting,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = locationName,
                onValueChange = { locationName = it },
                label = { Text("Location") },
                placeholder = { Text("Haneda Airport Terminal 3") },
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
                    value = priceDecimal,
                    onValueChange = { priceDecimal = it },
                    label = { Text("Price") },
                    placeholder = { Text("199.00") },
                    singleLine = true,
                    enabled = !submitting,
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Decimal,
                        imeAction = ImeAction.Next,
                    ),
                    modifier = Modifier.weight(1f),
                )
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
            }

            OutlinedTextField(
                value = notes,
                onValueChange = { notes = it },
                label = { Text("Notes") },
                minLines = 2,
                maxLines = 4,
                enabled = !submitting,
                shape = RoundedCornerShape(14.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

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
                            errorMessage = "Title is required."
                            return@LiquidGlassButton
                        }
                        val parsedPriceCents = priceDecimal.trim().let { raw ->
                            if (raw.isEmpty()) null
                            else {
                                val parsed = raw.toDoubleOrNull()
                                if (parsed == null || parsed < 0.0) {
                                    errorMessage = "Enter a valid non-negative price."
                                    return@LiquidGlassButton
                                }
                                (parsed * 100.0).roundToInt()
                            }
                        }

                        scope.launch {
                            submitting = true
                            errorMessage = null
                            val result = onCreateBooking(
                                CreateBookingBody(
                                    type = type,
                                    title = trimmedTitle,
                                    provider = provider.trim().ifEmpty { null },
                                    confirmationCode = confirmationCode.trim().ifEmpty { null },
                                    startsAt = startsAt.trim().ifEmpty { null },
                                    locationName = locationName.trim().ifEmpty { null },
                                    priceCents = parsedPriceCents,
                                    currency = currency.trim().uppercase(Locale.US).ifEmpty {
                                        defaultCurrency.ifBlank { "USD" }
                                    },
                                    notes = notes.trim().ifEmpty { null },
                                ),
                            )
                            submitting = false
                            result.onSuccess {
                                onDismiss()
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Failed to create booking"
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
                    Text("Save Booking", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun FilterChipPill(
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

private fun bookingTypeIcon(type: String): ImageVector = when (type) {
    "flight" -> Icons.Rounded.Flight
    "hotel" -> Icons.Rounded.Hotel
    "train" -> Icons.Rounded.DirectionsTransit
    "car" -> Icons.Rounded.DirectionsCar
    "restaurant" -> Icons.Rounded.Restaurant
    else -> Icons.Rounded.ConfirmationNumber
}

private fun bookingTypeColor(
    type: String,
    accent: Color,
    success: Color,
    warning: Color,
): Color = when (type) {
    "flight" -> accent
    "hotel" -> success
    "restaurant" -> warning
    else -> accent
}
