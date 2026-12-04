package app.meridian.android

import app.meridian.android.core.network.AuthSessionResponse
import app.meridian.android.core.network.ExpenseSummaryResponse
import app.meridian.android.core.network.IngestResponse
import app.meridian.android.core.network.RouteResponse
import app.meridian.android.core.network.TripSyncResponse
import app.meridian.android.core.network.WeatherResponse
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiModelsSerializationTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    @Test
    fun decodesAuthSessionResponse() {
        val raw = """
            {
              "user": {
                "id": "11111111-1111-1111-1111-111111111111",
                "email": "demo@meridian.local",
                "name": "Demo Traveler",
                "avatarUrl": null,
                "instanceRole": "admin",
                "homeCurrency": "EUR",
                "preferences": {},
                "createdAt": "2026-10-01T10:00:00.000Z",
                "updatedAt": "2026-10-01T10:00:00.000Z"
              },
              "accessToken": "eyJ.access.token",
              "refreshToken": "refresh_token_123456",
              "expiresAt": "2026-10-01T10:15:00.000Z"
            }
        """.trimIndent()

        val decoded = json.decodeFromString<AuthSessionResponse>(raw)
        assertEquals("demo@meridian.local", decoded.user.email)
        assertEquals("EUR", decoded.user.homeCurrency)
        assertEquals("eyJ.access.token", decoded.accessToken)
    }

    @Test
    fun decodesTripSyncResponseWithTombstones() {
        val raw = """
            {
              "serverTime": "2026-10-15T12:34:56.000Z",
              "isFullSync": false,
              "trip": {
                "id": "22222222-2222-2222-2222-222222222222",
                "ownerId": "11111111-1111-1111-1111-111111111111",
                "title": "4 Days in Lisbon",
                "subtitle": null,
                "destination": "Lisbon, Portugal",
                "startDate": "2026-10-15",
                "endDate": "2026-10-18",
                "timezone": "Europe/Lisbon",
                "currency": "EUR",
                "coverImageUrl": null,
                "centerLat": 38.7223,
                "centerLng": -9.1393,
                "defaultZoom": 12.0,
                "budgetCents": 150000,
                "visibility": "link",
                "shareToken": "lisbon-4-day-demo",
                "archivedAt": null,
                "createdAt": "2026-10-01T10:00:00.000Z",
                "updatedAt": "2026-10-15T12:34:56.000Z"
              },
              "members": [],
              "days": [],
              "stops": [],
              "bookings": [],
              "expenses": [],
              "expenseSplits": [],
              "checklists": [],
              "checklistItems": [],
              "attachments": [],
              "deleted": {
                "days": [],
                "stops": ["33333333-3333-3333-3333-333333333333"],
                "bookings": [],
                "expenses": [],
                "checklists": [],
                "checklistItems": [],
                "attachments": []
              }
            }
        """.trimIndent()

        val decoded = json.decodeFromString<TripSyncResponse>(raw)
        assertFalse(decoded.isFullSync)
        assertEquals("4 Days in Lisbon", decoded.trip.title)
        assertEquals(listOf("33333333-3333-3333-3333-333333333333"), decoded.deleted.stops)
    }

    @Test
    fun decodesExpenseSummaryRouteWeatherAndIngest() {
        val summaryRaw = """
            {
              "totalsByCurrency": { "EUR": 4200 },
              "totalsByCategory": [
                { "category": "food", "currency": "EUR", "totalCents": 4200, "count": 1 }
              ],
              "tripBudget": {
                "budgetCents": 150000,
                "currency": "EUR",
                "spentInTripCurrencyCents": 4200,
                "remainingCents": 145800
              },
              "balancesByCurrency": {
                "EUR": {
                  "balances": [
                    { "userId": "u1", "name": "Alex", "paidCents": 4200, "owedCents": 2100, "netCents": 2100 }
                  ],
                  "settlements": [
                    { "fromUserId": "u2", "fromName": "Sam", "toUserId": "u1", "toName": "Alex", "amountCents": 2100 }
                  ]
                }
              }
            }
        """.trimIndent()
        val summary = json.decodeFromString<ExpenseSummaryResponse>(summaryRaw)
        assertEquals(145800, summary.tripBudget.remainingCents)
        assertEquals(1, summary.balancesByCurrency["EUR"]?.settlements?.size)

        val routeRaw = """
            {
              "mode": "walk",
              "distanceMeters": 1450.5,
              "durationSeconds": 1080.0,
              "geometry": { "type": "LineString", "coordinates": [[-9.14, 38.71], [-9.13, 38.72]] },
              "legs": [{ "distanceMeters": 1450.5, "durationSeconds": 1080.0 }],
              "isFallback": false
            }
        """.trimIndent()
        val route = json.decodeFromString<RouteResponse>(routeRaw)
        assertEquals(2, route.geometry.coordinates.size)
        assertFalse(route.isFallback)

        val weatherRaw = """
            {
              "lat": 38.72,
              "lng": -9.14,
              "startDate": "2026-10-15",
              "endDate": "2026-10-15",
              "days": [{ "date": "2026-10-15", "tempMaxC": 23.4, "tempMinC": 16.1, "precipitationMm": 0.0, "weatherCode": 1 }]
            }
        """.trimIndent()
        val weather = json.decodeFromString<WeatherResponse>(weatherRaw)
        assertEquals(1, weather.days.size)
        assertEquals(23.4, weather.days[0].tempMaxC ?: 0.0, 0.001)

        val ingestRaw = """
            {
              "source": "heuristic",
              "committed": true,
              "stops": [{ "name": "Belem Tower", "category": "sight" }],
              "bookings": [{ "type": "hotel", "title": "AlmaLusa", "confirmationCode": "XYZ123" }],
              "createdStopIds": ["s1"],
              "createdBookingIds": ["b1"]
            }
        """.trimIndent()
        val ingest = json.decodeFromString<IngestResponse>(ingestRaw)
        assertTrue(ingest.committed)
        assertNotNull(ingest.bookings.firstOrNull()?.confirmationCode)
    }
}
