package app.meridian.android.ui.wallet

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.DirectionsTransit
import androidx.compose.material.icons.rounded.Flight
import androidx.compose.material.icons.rounded.Hotel
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Restaurant
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.BookingDto
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.util.bookingTypeLabel
import app.meridian.android.core.util.formatDateTimeShort
import app.meridian.android.core.util.formatMoney
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import kotlinx.coroutines.launch

@Composable
fun GlobalWalletScreen(
    trips: List<TripListItemDto>,
    allBookings: List<BookingDto>,
    isSyncing: Boolean,
    onOpenTripWallet: (tripId: String) -> Unit,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    var selectedTripId by rememberSaveable { mutableStateOf<String?>(null) }

    val tripsById = remember(trips) { trips.associateBy { it.id } }

    val filteredBookings = remember(allBookings, selectedTripId) {
        if (selectedTripId == null) {
            allBookings
        } else {
            allBookings.filter { it.tripId == selectedTripId }
        }
    }

    val tripCountWithBookings = remember(allBookings) {
        allBookings.map { it.tripId }.distinct().size
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background)
            .statusBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 20.dp, end = 12.dp, top = 16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "TRAVEL WALLET",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.2.sp,
                    color = palette.accent,
                )
                Text(
                    text = "Wallet",
                    fontFamily = EditorialSerif,
                    fontSize = 30.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "${filteredBookings.size} booking${if (filteredBookings.size == 1) "" else "s"} across $tripCountWithBookings trip${if (tripCountWithBookings == 1) "" else "s"}",
                    fontSize = 13.sp,
                    color = palette.textMuted,
                )
            }

            IconButton(
                onClick = onRefresh,
                enabled = !isSyncing,
            ) {
                if (isSyncing) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = palette.accent,
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Refresh bookings",
                        tint = palette.textSecondary,
                    )
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            WalletTripFilterPill(
                label = "All Trips",
                selected = selectedTripId == null,
                onClick = { selectedTripId = null },
            )
            trips.forEach { trip ->
                WalletTripFilterPill(
                    label = trip.title,
                    selected = selectedTripId == trip.id,
                    onClick = {
                        selectedTripId = if (selectedTripId == trip.id) null else trip.id
                    },
                )
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 112.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (filteredBookings.isEmpty()) {
                item(key = "global_wallet_empty") {
                    EditorialCard(
                        modifier = Modifier.fillMaxWidth(),
                        cornerRadius = 22.dp,
                        contentPadding = PaddingValues(22.dp),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ConfirmationNumber,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(30.dp),
                            )
                            Text(
                                text = "No confirmations yet",
                                fontFamily = EditorialSerif,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold,
                                color = palette.textPrimary,
                            )
                            Text(
                                text = if (selectedTripId == null) {
                                    "Flights, stays, rail tickets, and dining reservations synced across your trips appear here."
                                } else {
                                    "This trip has no saved bookings yet."
                                },
                                fontSize = 13.sp,
                                color = palette.textSecondary,
                            )
                        }
                    }
                }
            } else {
                items(filteredBookings, key = { it.id }) { booking ->
                    val parentTrip = tripsById[booking.tripId]
                    GlobalBookingCard(
                        booking = booking,
                        tripTitle = parentTrip?.title ?: "Trip",
                        defaultCurrency = parentTrip?.currency ?: "USD",
                        onOpenTripWallet = { onOpenTripWallet(booking.tripId) },
                    )
                }
            }
        }
    }
}

@Composable
private fun WalletTripFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val bgColor = if (selected) palette.inkPrimary else palette.surface
    val fgColor = if (selected) palette.inkOnPrimary else palette.textSecondary
    val borderColor = if (selected) palette.inkPrimary else palette.borderSubtle

    Box(
        modifier = Modifier
            .clip(CircleShape)
            .background(bgColor)
            .border(1.dp, borderColor, CircleShape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = fgColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun GlobalBookingCard(
    booking: BookingDto,
    tripTitle: String,
    defaultCurrency: String,
    onOpenTripWallet: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()

    var codeRevealed by rememberSaveable(booking.id) { mutableStateOf(false) }
    var copiedCode by remember(booking.id) { mutableStateOf(false) }

    val badgeColor = walletBookingColor(
        type = booking.type,
        accent = palette.accent,
        success = palette.success,
        warning = palette.warning,
    )

    EditorialCard(
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 22.dp,
        contentPadding = PaddingValues(16.dp),
    ) {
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
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .clip(CircleShape)
                        .background(palette.background)
                        .border(1.dp, palette.borderSubtle, CircleShape)
                        .clickable(onClick = onOpenTripWallet)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Text(
                        text = tripTitle,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = "Open trip wallet",
                        tint = palette.textMuted,
                        modifier = Modifier.size(12.dp),
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = walletBookingIcon(booking.type),
                        contentDescription = null,
                        tint = badgeColor,
                        modifier = Modifier.size(16.dp),
                    )
                    LiquidGlassBadge(
                        label = bookingTypeLabel(booking.type),
                        color = badgeColor,
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = booking.title,
                    fontFamily = EditorialSerif,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!booking.provider.isNullOrBlank()) {
                    Text(
                        text = booking.provider,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = palette.textSecondary,
                    )
                }
            }

            val dateSummary = remember(booking.startsAt, booking.endsAt) {
                val start = formatDateTimeShort(booking.startsAt)
                val end = formatDateTimeShort(booking.endsAt)
                when {
                    start.isNotEmpty() && end.isNotEmpty() -> "$start - $end"
                    start.isNotEmpty() -> start
                    end.isNotEmpty() -> end
                    else -> null
                }
            }

            if (dateSummary != null || !booking.locationName.isNullOrBlank() || booking.priceCents != null) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (dateSummary != null) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Schedule,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = dateSummary,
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
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = booking.locationName,
                                fontSize = 12.sp,
                                color = palette.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    booking.priceCents?.let { cents ->
                        Text(
                            text = formatMoney(cents, booking.currency ?: defaultCurrency),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                    }
                }
            }

            val code = booking.confirmationCode?.trim()
            if (!code.isNullOrEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(palette.background)
                        .border(1.dp, palette.borderSubtle, RoundedCornerShape(14.dp))
                        .padding(start = 12.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = "CONFIRMATION",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 0.8.sp,
                            color = palette.textMuted,
                        )
                        Text(
                            text = if (codeRevealed) code else "*".repeat(code.length.coerceIn(6, 12)),
                            fontFamily = FontFamily.Monospace,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = { codeRevealed = !codeRevealed },
                            modifier = Modifier.size(36.dp),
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
                                scope.launch {
                                    clipboard.setClipEntry(
                                        ClipEntry(ClipData.newPlainText("Confirmation Code", code)),
                                    )
                                    copiedCode = true
                                }
                            },
                            modifier = Modifier.size(36.dp),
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
                    color = palette.textSecondary,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

private fun walletBookingIcon(type: String): ImageVector = when (type) {
    "flight" -> Icons.Rounded.Flight
    "hotel" -> Icons.Rounded.Hotel
    "train" -> Icons.Rounded.DirectionsTransit
    "car" -> Icons.Rounded.DirectionsCar
    "restaurant" -> Icons.Rounded.Restaurant
    else -> Icons.Rounded.ConfirmationNumber
}

private fun walletBookingColor(
    type: String,
    accent: Color,
    success: Color,
    warning: Color,
): Color = when (type) {
    "flight" -> accent
    "hotel" -> success
    "train" -> accent
    "restaurant" -> warning
    else -> accent
}
