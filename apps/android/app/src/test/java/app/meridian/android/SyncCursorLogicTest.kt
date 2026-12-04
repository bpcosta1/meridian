package app.meridian.android

import app.meridian.android.core.sync.SyncReconciler
import org.junit.Assert.assertEquals
import org.junit.Test

class SyncCursorLogicTest {
    @Test
    fun applyTombstonesRemovesDeletedIdsWhilePreservingOrder() {
        val current = listOf("id-1", "id-2", "id-3", "id-4")
        val deleted = listOf("id-2", "id-4", "missing-id")
        val result = SyncReconciler.applyTombstones(current, deleted)
        assertEquals(listOf("id-1", "id-3"), result)
    }

    @Test
    fun applyTombstonesWithEmptyDeletedListIsNoOp() {
        val current = listOf("a", "b")
        assertEquals(current, SyncReconciler.applyTombstones(current, emptyList()))
    }

    @Test
    fun mergeListsUpsertsUpdatesAndDropsTombstones() {
        val result = SyncReconciler.mergeLists(
            existing = listOf("1:alpha", "2:beta", "3:gamma"),
            updates = listOf("2:beta-updated", "4:delta"),
            deletedIds = setOf("1"),
            idSelector = { it.substringBefore(":") },
        )
        assertEquals(listOf("2:beta-updated", "3:gamma", "4:delta"), result)
    }
}
