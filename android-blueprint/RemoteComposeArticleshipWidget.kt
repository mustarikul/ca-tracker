package com.catracker.app.widgets

import androidx.compose.remote.core.operations.layout.modifiers.*
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Blueprint for the Articleship Days Left animated-shape widget using Android Remote Compose.
 *
 * - Symmetric 12-lobe Material 3 Expressive sundial medallion with rounded precision arc.
 * - Never shows negative days before startDate or after endDate.
 * - Completion is locked until today.isAfter(endDate) (no Confirm Done button on Journey hero).
 * - Uses Google Sans Flex (no monospace fonts).
 */
data class ArticleshipWidgetState(
    val fullName: String,
    val icabRegNo: String,
    val firmName: String,
    val principalName: String,
    val startDate: LocalDate,
    val endDate: LocalDate,
    val confirmedComplete: Boolean,
) {
    fun isConfirmedDone(today: LocalDate = LocalDate.now()): Boolean =
        confirmedComplete && today.isAfter(endDate)

    fun daysLeft(today: LocalDate = LocalDate.now()): Long {
        if (isConfirmedDone(today)) return 0L
        if (today.isBefore(startDate)) return ChronoUnit.DAYS.between(startDate, endDate).coerceAtLeast(1L)
        if (today.isAfter(endDate)) return 0L
        return ChronoUnit.DAYS.between(today, endDate).coerceAtLeast(0L)
    }

    fun progressFraction(today: LocalDate = LocalDate.now()): Float {
        if (isConfirmedDone(today)) return 1f
        if (today.isBefore(startDate)) return 0f
        if (today.isAfter(endDate)) return 1f
        val total = ChronoUnit.DAYS.between(startDate, endDate).coerceAtLeast(1L).toFloat()
        val elapsed = ChronoUnit.DAYS.between(startDate, today).coerceAtLeast(0L).toFloat()
        return (elapsed / total).coerceIn(0f, 1f)
    }
}
