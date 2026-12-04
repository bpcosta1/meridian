package app.meridian.android.core.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        TripEntity::class,
        TripMemberEntity::class,
        DayEntity::class,
        StopEntity::class,
        BookingEntity::class,
        ExpenseEntity::class,
        ExpenseSplitEntity::class,
        ChecklistEntity::class,
        ChecklistItemEntity::class,
        AttachmentEntity::class,
        SyncCursorEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class MeridianDatabase : RoomDatabase() {
    abstract fun tripDao(): TripDao

    companion object {
        fun build(context: Context): MeridianDatabase =
            Room.databaseBuilder(
                context.applicationContext,
                MeridianDatabase::class.java,
                "meridian_offline.db",
            )
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
    }
}
