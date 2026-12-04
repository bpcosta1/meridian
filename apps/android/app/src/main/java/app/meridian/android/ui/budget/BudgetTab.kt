package app.meridian.android.ui.budget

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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.CreateExpenseBody
import app.meridian.android.core.network.ExpenseDto
import app.meridian.android.core.network.ExpenseSummaryResponse
import app.meridian.android.core.network.SyncMemberDto
import app.meridian.android.core.network.TripDto
import app.meridian.android.core.util.EXPENSE_CATEGORIES
import app.meridian.android.core.util.expenseCategoryLabel
import app.meridian.android.core.util.formatDateShort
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
fun BudgetTab(
    trip: TripDto,
    members: List<SyncMemberDto>,
    expenses: List<ExpenseDto>,
    summary: ExpenseSummaryResponse?,
    onCreateExpense: suspend (CreateExpenseBody) -> Result<Unit>,
    onDeleteExpense: (String) -> Unit,
    onToggleSplitSettled: (expenseId: String, splitId: String, settled: Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    var showAddSheet by remember { mutableStateOf(false) }

    val memberNamesById = remember(members) {
        members.associate { it.userId to it.name }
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
                    text = "Budget",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "${expenses.size} expense${if (expenses.size == 1) "" else "s"}",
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
                    text = "Add Expense",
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
            item(key = "trip_budget_card") {
                TripBudgetCard(
                    trip = trip,
                    expenses = expenses,
                    summary = summary,
                )
            }

            item(key = "who_owes_whom_card") {
                WhoOwesWhomCard(summary = summary)
            }

            if (expenses.isEmpty()) {
                item(key = "expenses_empty") {
                    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ReceiptLong,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(28.dp),
                            )
                            Text(
                                text = "No expenses recorded",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.textPrimary,
                            )
                            Text(
                                text = "Log shared costs and track who owes whom.",
                                fontSize = 12.sp,
                                color = palette.textMuted,
                            )
                        }
                    }
                }
            } else {
                items(expenses, key = { it.id }) { expense ->
                    ExpenseCard(
                        expense = expense,
                        memberNamesById = memberNamesById,
                        onDelete = { onDeleteExpense(expense.id) },
                        onToggleSplitSettled = onToggleSplitSettled,
                    )
                }
            }
        }
    }

    if (showAddSheet) {
        AddExpenseSheet(
            defaultCurrency = trip.currency,
            members = members,
            onCreateExpense = onCreateExpense,
            onDismiss = { showAddSheet = false },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TripBudgetCard(
    trip: TripDto,
    expenses: List<ExpenseDto>,
    summary: ExpenseSummaryResponse?,
) {
    val palette = LocalMeridianColors.current

    val fallbackTotals = remember(expenses) {
        expenses
            .groupBy { it.currency.uppercase(Locale.US) }
            .mapValues { (_, list) -> list.sumOf { it.amountCents } }
    }

    val totalsByCurrency = summary?.totalsByCurrency ?: fallbackTotals
    val budgetCents = summary?.tripBudget?.budgetCents ?: trip.budgetCents
    val budgetCurrency = summary?.tripBudget?.currency ?: trip.currency
    val spentInTripCurrency = summary?.tripBudget?.spentInTripCurrencyCents
        ?: expenses
            .filter { it.currency.equals(budgetCurrency, ignoreCase = true) }
            .sumOf { it.amountCents }
    val remainingCents = summary?.tripBudget?.remainingCents
        ?: budgetCents?.let { it - spentInTripCurrency }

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
                Text(
                    text = "Trip Budget",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.textPrimary,
                )
                if (summary == null) {
                    LiquidGlassBadge(
                        label = "Offline estimate",
                        color = palette.warning,
                    )
                }
            }

            if (budgetCents != null && budgetCents > 0) {
                val progress = (spentInTripCurrency.toFloat() / budgetCents.toFloat()).coerceIn(0f, 1f)
                val overBudget = spentInTripCurrency > budgetCents

                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                        .clip(CircleShape),
                    color = if (overBudget) palette.danger else palette.accent,
                    trackColor = palette.glassBorder,
                    strokeCap = StrokeCap.Round,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "${formatMoney(spentInTripCurrency, budgetCurrency)} of ${formatMoney(budgetCents, budgetCurrency)}",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = palette.textSecondary,
                    )
                    if (remainingCents != null) {
                        val remainingLabel = if (remainingCents >= 0) {
                            "${formatMoney(remainingCents, budgetCurrency)} left"
                        } else {
                            "${formatMoney(-remainingCents, budgetCurrency)} over"
                        }
                        Text(
                            text = remainingLabel,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (remainingCents >= 0) palette.success else palette.danger,
                        )
                    }
                }
            } else {
                Text(
                    text = "No trip budget target set.",
                    fontSize = 13.sp,
                    color = palette.textMuted,
                )
            }

            if (totalsByCurrency.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    totalsByCurrency.entries.forEach { (curr, totalCents) ->
                        LiquidGlassBadge(
                            label = "$curr: ${formatMoney(totalCents, curr)}",
                            color = palette.accent,
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WhoOwesWhomCard(
    summary: ExpenseSummaryResponse?,
) {
    val palette = LocalMeridianColors.current
    val balancesByCurrency = summary?.balancesByCurrency.orEmpty()
    val hasAnySettlements = balancesByCurrency.values.any { it.settlements.isNotEmpty() }
    val hasAnyBalances = balancesByCurrency.values.any { it.balances.isNotEmpty() }

    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.SwapHoriz,
                    contentDescription = null,
                    tint = palette.accent,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = "Who Owes Whom",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.textPrimary,
                )
            }

            if (!hasAnySettlements && !hasAnyBalances) {
                Text(
                    text = "All settled",
                    fontSize = 13.sp,
                    color = palette.success,
                    fontWeight = FontWeight.Medium,
                )
            } else {
                if (!hasAnySettlements) {
                    Text(
                        text = "All settled",
                        fontSize = 13.sp,
                        color = palette.success,
                        fontWeight = FontWeight.Medium,
                    )
                }

                balancesByCurrency.forEach { (currency, currSummary) ->
                    if (currSummary.settlements.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            currSummary.settlements.forEach { transfer ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surface.copy(alpha = 0.5f))
                                        .padding(horizontal = 10.dp, vertical = 7.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "${transfer.fromName} -> ${transfer.toName}",
                                        fontSize = 13.sp,
                                        color = palette.textPrimary,
                                        fontWeight = FontWeight.Medium,
                                    )
                                    Text(
                                        text = formatMoney(transfer.amountCents, currency),
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.warning,
                                    )
                                }
                            }
                        }
                    }

                    if (currSummary.balances.isNotEmpty()) {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            currSummary.balances.forEach { bal ->
                                val prefix = if (bal.netCents > 0) "+" else ""
                                val color = when {
                                    bal.netCents > 0 -> palette.success
                                    bal.netCents < 0 -> palette.danger
                                    else -> palette.textMuted
                                }
                                LiquidGlassBadge(
                                    label = "${bal.name}: $prefix${formatMoney(bal.netCents, currency)}",
                                    color = color,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ExpenseCard(
    expense: ExpenseDto,
    memberNamesById: Map<String, String>,
    onDelete: () -> Unit,
    onToggleSplitSettled: (expenseId: String, splitId: String, settled: Boolean) -> Unit,
) {
    val palette = LocalMeridianColors.current
    val payerName = memberNamesById[expense.paidByUserId] ?: "Member"

    LiquidGlassCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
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
                    LiquidGlassBadge(
                        label = expenseCategoryLabel(expense.category),
                        color = palette.accent,
                    )
                    if (!expense.incurredOn.isNullOrBlank()) {
                        Text(
                            text = formatDateShort(expense.incurredOn),
                            fontSize = 12.sp,
                            color = palette.textMuted,
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        text = formatMoney(expense.amountCents, expense.currency),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.textPrimary,
                    )
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(32.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Delete expense",
                            tint = palette.danger,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = expense.title,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "Paid by $payerName",
                    fontSize = 12.sp,
                    color = palette.textSecondary,
                )
            }

            if (!expense.notes.isNullOrBlank()) {
                Text(
                    text = expense.notes,
                    fontSize = 12.sp,
                    color = palette.textMuted,
                )
            }

            if (expense.splits.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    expense.splits.forEach { split ->
                        val name = memberNamesById[split.userId] ?: "Member"
                        val pillBg = if (split.settled) {
                            palette.success.copy(alpha = 0.16f)
                        } else {
                            palette.surface.copy(alpha = 0.55f)
                        }
                        val pillBorder = if (split.settled) {
                            palette.success.copy(alpha = 0.55f)
                        } else {
                            palette.glassBorder
                        }
                        val textColor = if (split.settled) palette.success else palette.textSecondary

                        Row(
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(pillBg)
                                .border(1.dp, pillBorder, CircleShape)
                                .clickable {
                                    onToggleSplitSettled(expense.id, split.id, !split.settled)
                                }
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            if (split.settled) {
                                Icon(
                                    imageVector = Icons.Rounded.Check,
                                    contentDescription = "Settled",
                                    tint = palette.success,
                                    modifier = Modifier.size(14.dp),
                                )
                            }
                            Text(
                                text = "$name: ${formatMoney(split.amountCents, expense.currency)}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = textColor,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun AddExpenseSheet(
    defaultCurrency: String,
    members: List<SyncMemberDto>,
    onCreateExpense: suspend (CreateExpenseBody) -> Result<Unit>,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember { mutableStateOf("") }
    var amountDecimal by remember { mutableStateOf("") }
    var currency by remember(defaultCurrency) {
        mutableStateOf(defaultCurrency.ifBlank { "USD" }.uppercase(Locale.US))
    }
    var category by remember { mutableStateOf(EXPENSE_CATEGORIES.first().first) }
    var paidByUserId by remember(members) {
        mutableStateOf(members.firstOrNull()?.userId)
    }
    var splitType by remember { mutableStateOf("equal") }
    var participantUserIds by remember(members) {
        mutableStateOf(members.map { it.userId }.toSet())
    }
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
                text = "Add Expense",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Title *") },
                placeholder = { Text("Ramen dinner, airport taxi") },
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
                    value = amountDecimal,
                    onValueChange = { amountDecimal = it },
                    label = { Text("Amount *") },
                    placeholder = { Text("42.50") },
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

            Text(
                text = "Category",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = palette.textMuted,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                EXPENSE_CATEGORIES.forEach { (key, label) ->
                    BudgetChip(
                        label = label,
                        selected = category == key,
                        onClick = { category = key },
                    )
                }
            }

            if (members.isNotEmpty()) {
                Text(
                    text = "Paid by",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = palette.textMuted,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    members.forEach { member ->
                        BudgetChip(
                            label = member.name,
                            selected = paidByUserId == member.userId,
                            onClick = { paidByUserId = member.userId },
                        )
                    }
                }
            }

            Text(
                text = "Split",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = palette.textMuted,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                BudgetChip(
                    label = "Equal",
                    selected = splitType == "equal",
                    onClick = { splitType = "equal" },
                )
                BudgetChip(
                    label = "None",
                    selected = splitType == "none",
                    onClick = { splitType = "none" },
                )
            }

            if (splitType == "equal" && members.isNotEmpty()) {
                Text(
                    text = "Participants",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = palette.textMuted,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    members.forEach { member ->
                        val included = member.userId in participantUserIds
                        BudgetChip(
                            label = member.name,
                            selected = included,
                            onClick = {
                                participantUserIds = if (included) {
                                    participantUserIds - member.userId
                                } else {
                                    participantUserIds + member.userId
                                }
                            },
                        )
                    }
                }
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
                            errorMessage = "Title is required."
                            return@LiquidGlassButton
                        }
                        val parsedAmount = amountDecimal.trim().toDoubleOrNull()
                        val amountCents = parsedAmount?.times(100.0)?.roundToInt() ?: 0
                        if (parsedAmount == null || amountCents <= 0) {
                            errorMessage = "Enter an amount greater than 0."
                            return@LiquidGlassButton
                        }
                        if (splitType == "equal" && members.isNotEmpty() && participantUserIds.isEmpty()) {
                            errorMessage = "Select at least one participant for an equal split."
                            return@LiquidGlassButton
                        }

                        scope.launch {
                            submitting = true
                            errorMessage = null
                            val result = onCreateExpense(
                                CreateExpenseBody(
                                    paidByUserId = paidByUserId,
                                    title = trimmedTitle,
                                    category = category,
                                    amountCents = amountCents,
                                    currency = currency.trim().uppercase(Locale.US).ifEmpty {
                                        defaultCurrency.ifBlank { "USD" }
                                    },
                                    splitType = splitType,
                                    participantUserIds = if (splitType == "equal" && participantUserIds.isNotEmpty()) {
                                        participantUserIds.toList()
                                    } else {
                                        null
                                    },
                                ),
                            )
                            submitting = false
                            result.onSuccess {
                                onDismiss()
                            }.onFailure { err ->
                                errorMessage = err.message ?: "Failed to save expense"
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
                    Text("Save Expense", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun BudgetChip(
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
