package app.meridian.android.ui.map

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.RouteResponse
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.ui.glass.LocalLiquidState
import io.github.fletchmckee.liquid.liquefiable
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.layers.SymbolLayer
import org.maplibre.android.style.sources.GeoJsonSource

private const val DARK_STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
private const val LIGHT_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"

private const val ROUTE_SOURCE_ID = "meridian-route-source"
private const val ROUTE_GLOW_LAYER_ID = "meridian-route-glow"
private const val ROUTE_LINE_LAYER_ID = "meridian-route-line"

private const val STOPS_SOURCE_ID = "meridian-stops-source"
private const val STOPS_SELECTED_LAYER_ID = "meridian-stops-selected"
private const val STOPS_CIRCLE_LAYER_ID = "meridian-stops-circle"
private const val STOPS_LABEL_LAYER_ID = "meridian-stops-label"
private const val STOPS_VISITED_LAYER_ID = "meridian-stops-visited"

class MeridianMapController {
    private var map: MapLibreMap? = null
    private var pendingAction: ((MapLibreMap) -> Unit)? = null

    internal fun attach(mapLibreMap: MapLibreMap) {
        map = mapLibreMap
        pendingAction?.invoke(mapLibreMap)
        pendingAction = null
    }

    internal fun detach() {
        map = null
    }

    fun zoomIn() {
        runOrQueue { it.animateCamera(CameraUpdateFactory.zoomIn()) }
    }

    fun zoomOut() {
        runOrQueue { it.animateCamera(CameraUpdateFactory.zoomOut()) }
    }

    fun fitStops(stops: List<StopDto>, fallbackCenter: LatLng?) {
        val points = stops.mapNotNull { stop ->
            val lat = stop.lat
            val lng = stop.lng
            if (lat != null && lng != null && lat.isFinite() && lng.isFinite()) {
                LatLng(lat, lng)
            } else {
                null
            }
        }
        runOrQueue { mapLibreMap ->
            when {
                points.isEmpty() -> {
                    if (fallbackCenter != null) {
                        mapLibreMap.animateCamera(
                            CameraUpdateFactory.newLatLngZoom(fallbackCenter, 11.0),
                        )
                    }
                }
                points.size == 1 -> {
                    mapLibreMap.animateCamera(
                        CameraUpdateFactory.newLatLngZoom(points.first(), 13.5),
                    )
                }
                else -> {
                    val distinctCoords = points.map { "${it.latitude},${it.longitude}" }.toSet()
                    if (distinctCoords.size < 2) {
                        mapLibreMap.animateCamera(
                            CameraUpdateFactory.newLatLngZoom(points.first(), 13.5),
                        )
                    } else {
                        val builder = LatLngBounds.Builder()
                        points.forEach { builder.include(it) }
                        val bounds = builder.build()
                        mapLibreMap.animateCamera(
                            CameraUpdateFactory.newLatLngBounds(bounds, 120),
                        )
                    }
                }
            }
        }
    }

    fun flyTo(lat: Double, lng: Double, zoom: Double = 14.5) {
        if (!lat.isFinite() || !lng.isFinite()) return
        runOrQueue { mapLibreMap ->
            mapLibreMap.animateCamera(
                CameraUpdateFactory.newLatLngZoom(LatLng(lat, lng), zoom),
            )
        }
    }

    private fun runOrQueue(action: (MapLibreMap) -> Unit) {
        val current = map
        if (current != null) {
            action(current)
        } else {
            pendingAction = action
        }
    }
}

@Composable
fun rememberMeridianMapController(): MeridianMapController = remember { MeridianMapController() }

@Composable
fun MeridianMapView(
    stops: List<StopDto>,
    days: List<DayDto>,
    route: RouteResponse?,
    selectedStopId: String?,
    darkTheme: Boolean,
    dropPinMode: Boolean,
    tripCenter: LatLng? = null,
    controller: MeridianMapController = rememberMeridianMapController(),
    modifier: Modifier = Modifier,
    onSelectStop: (String?) -> Unit,
    onDropPin: (Double, Double) -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val liquidState = LocalLiquidState.current

    val styleUrl = if (darkTheme) DARK_STYLE_URL else LIGHT_STYLE_URL
    val routeGeoJson = remember(route) { buildRouteGeoJson(route) }
    val isFallbackRoute = route?.isFallback == true
    val stopsGeoJson = remember(stops, days, selectedStopId) {
        buildStopsGeoJson(stops = stops, days = days, selectedStopId = selectedStopId)
    }

    val latestDropPinMode by rememberUpdatedState(dropPinMode)
    val latestOnSelectStop by rememberUpdatedState(onSelectStop)
    val latestOnDropPin by rememberUpdatedState(onDropPin)
    val latestRouteGeoJson by rememberUpdatedState(routeGeoJson)
    val latestStopsGeoJson by rememberUpdatedState(stopsGeoJson)
    val latestIsFallbackRoute by rememberUpdatedState(isFallbackRoute)

    val mapView = remember(context) {
        val options = MapLibreMapOptions.createFromAttributes(context)
            .textureMode(true)
        MapView(context, options).apply {
            onCreate(null)
        }
    }

    var mapLibreMap by remember { mutableStateOf<MapLibreMap?>(null) }
    var loadedStyleUrl by remember { mutableStateOf<String?>(null) }
    var appliedFallbackState by remember { mutableStateOf<Boolean?>(null) }

    DisposableEffect(lifecycleOwner, mapView) {
        var destroyed = false
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> {
                    if (!destroyed) {
                        destroyed = true
                        controller.detach()
                        mapView.onDestroy()
                    }
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            if (!destroyed) {
                destroyed = true
                controller.detach()
                runCatching { mapView.onPause() }
                runCatching { mapView.onStop() }
                runCatching { mapView.onDestroy() }
            }
        }
    }

    LaunchedEffect(mapView) {
        mapView.getMapAsync { map ->
            map.uiSettings.apply {
                isCompassEnabled = false
                isLogoEnabled = false
                isAttributionEnabled = true
                isRotateGesturesEnabled = true
            }
            if (tripCenter != null) {
                map.moveCamera(CameraUpdateFactory.newLatLngZoom(tripCenter, 11.0))
            }
            map.addOnMapClickListener { point ->
                val screenPt = map.projection.toScreenLocation(point)
                val hits = map.queryRenderedFeatures(screenPt, STOPS_CIRCLE_LAYER_ID)
                val hitStopId = hits.firstOrNull()
                    ?.takeIf { it.hasProperty("stopId") }
                    ?.getStringProperty("stopId")
                    ?.takeIf { it.isNotBlank() }

                when {
                    hitStopId != null -> {
                        latestOnSelectStop(hitStopId)
                        true
                    }
                    latestDropPinMode -> {
                        latestOnDropPin(point.latitude, point.longitude)
                        true
                    }
                    else -> {
                        latestOnSelectStop(null)
                        false
                    }
                }
            }
            map.addOnMapLongClickListener { point ->
                latestOnDropPin(point.latitude, point.longitude)
                true
            }
            controller.attach(map)
            mapLibreMap = map
        }
    }

    LaunchedEffect(mapLibreMap, styleUrl) {
        val map = mapLibreMap ?: return@LaunchedEffect
        if (loadedStyleUrl == styleUrl && map.style?.isFullyLoaded == true) return@LaunchedEffect
        map.setStyle(Style.Builder().fromUri(styleUrl)) { style ->
            loadedStyleUrl = styleUrl
            ensureMeridianLayers(
                style = style,
                routeGeoJson = latestRouteGeoJson,
                stopsGeoJson = latestStopsGeoJson,
                isFallbackRoute = latestIsFallbackRoute,
            )
            appliedFallbackState = latestIsFallbackRoute
        }
    }

    LaunchedEffect(mapLibreMap, routeGeoJson, stopsGeoJson, isFallbackRoute) {
        val map = mapLibreMap ?: return@LaunchedEffect
        val style = map.style ?: return@LaunchedEffect
        if (!style.isFullyLoaded) return@LaunchedEffect

        val routeSource = style.getSourceAs<GeoJsonSource>(ROUTE_SOURCE_ID)
        val stopsSource = style.getSourceAs<GeoJsonSource>(STOPS_SOURCE_ID)
        if (routeSource == null || stopsSource == null || appliedFallbackState != isFallbackRoute) {
            ensureMeridianLayers(
                style = style,
                routeGeoJson = routeGeoJson,
                stopsGeoJson = stopsGeoJson,
                isFallbackRoute = isFallbackRoute,
            )
            appliedFallbackState = isFallbackRoute
        } else {
            routeSource.setGeoJson(routeGeoJson)
            stopsSource.setGeoJson(stopsGeoJson)
        }
    }

    val containerModifier = modifier.then(
        if (liquidState != null) Modifier.liquefiable(liquidState) else Modifier,
    )

    Box(modifier = containerModifier) {
        AndroidView(
            factory = { mapView },
            modifier = Modifier.fillMaxSize(),
        )
    }
}

private fun ensureMeridianLayers(
    style: Style,
    routeGeoJson: String,
    stopsGeoJson: String,
    isFallbackRoute: Boolean,
) {
    val existingRouteSource = style.getSourceAs<GeoJsonSource>(ROUTE_SOURCE_ID)
    if (existingRouteSource == null) {
        style.addSource(GeoJsonSource(ROUTE_SOURCE_ID, routeGeoJson))
    } else {
        existingRouteSource.setGeoJson(routeGeoJson)
    }

    val existingStopsSource = style.getSourceAs<GeoJsonSource>(STOPS_SOURCE_ID)
    if (existingStopsSource == null) {
        style.addSource(GeoJsonSource(STOPS_SOURCE_ID, stopsGeoJson))
    } else {
        existingStopsSource.setGeoJson(stopsGeoJson)
    }

    if (style.getLayer(ROUTE_GLOW_LAYER_ID) == null) {
        style.addLayer(
            LineLayer(ROUTE_GLOW_LAYER_ID, ROUTE_SOURCE_ID).withProperties(
                PropertyFactory.lineColor("#38BDF8"),
                PropertyFactory.lineWidth(10f),
                PropertyFactory.lineOpacity(0.22f),
                PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
                PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            ),
        )
    }

    if (style.getLayer(ROUTE_LINE_LAYER_ID) != null) {
        style.removeLayer(ROUTE_LINE_LAYER_ID)
    }
    val lineProps = buildList {
        add(PropertyFactory.lineColor("#38BDF8"))
        add(PropertyFactory.lineWidth(3.5f))
        add(PropertyFactory.lineOpacity(0.95f))
        add(PropertyFactory.lineCap(Property.LINE_CAP_ROUND))
        add(PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND))
        if (isFallbackRoute) {
            add(PropertyFactory.lineDasharray(arrayOf(2.2f, 2.0f)))
        }
    }.toTypedArray()
    style.addLayer(
        LineLayer(ROUTE_LINE_LAYER_ID, ROUTE_SOURCE_ID).withProperties(*lineProps),
    )

    if (style.getLayer(STOPS_SELECTED_LAYER_ID) == null) {
        style.addLayer(
            CircleLayer(STOPS_SELECTED_LAYER_ID, STOPS_SOURCE_ID)
                .withFilter(Expression.eq(Expression.get("selected"), Expression.literal(true)))
                .withProperties(
                    PropertyFactory.circleRadius(20f),
                    PropertyFactory.circleColor("#38BDF8"),
                    PropertyFactory.circleOpacity(0.28f),
                    PropertyFactory.circleStrokeColor("#F8FAFC"),
                    PropertyFactory.circleStrokeWidth(2.5f),
                ),
        )
    }

    if (style.getLayer(STOPS_CIRCLE_LAYER_ID) == null) {
        style.addLayer(
            CircleLayer(STOPS_CIRCLE_LAYER_ID, STOPS_SOURCE_ID).withProperties(
                PropertyFactory.circleRadius(13f),
                PropertyFactory.circleColor(Expression.get("color")),
                PropertyFactory.circleStrokeColor("#060D1A"),
                PropertyFactory.circleStrokeWidth(2f),
                PropertyFactory.circleOpacity(0.96f),
            ),
        )
    }

    if (style.getLayer(STOPS_LABEL_LAYER_ID) == null) {
        val fontStack = resolveStyleFontStack(style)
        style.addLayer(
            SymbolLayer(STOPS_LABEL_LAYER_ID, STOPS_SOURCE_ID).withProperties(
                PropertyFactory.textField(Expression.get("label")),
                PropertyFactory.textFont(fontStack),
                PropertyFactory.textSize(11f),
                PropertyFactory.textColor("#060D1A"),
                PropertyFactory.textAllowOverlap(true),
                PropertyFactory.textIgnorePlacement(true),
            ),
        )
    }

    if (style.getLayer(STOPS_VISITED_LAYER_ID) == null) {
        style.addLayer(
            CircleLayer(STOPS_VISITED_LAYER_ID, STOPS_SOURCE_ID)
                .withFilter(Expression.eq(Expression.get("visited"), Expression.literal(true)))
                .withProperties(
                    PropertyFactory.circleRadius(4.5f),
                    PropertyFactory.circleColor("#34D399"),
                    PropertyFactory.circleStrokeColor("#060D1A"),
                    PropertyFactory.circleStrokeWidth(1.5f),
                    PropertyFactory.circleTranslate(arrayOf(9f, -9f)),
                ),
        )
    }
}

private fun resolveStyleFontStack(style: Style): Array<String> {
    for (layer in style.layers) {
        if (layer is SymbolLayer) {
            val value = layer.textFont.value
            if (value is Array<*>) {
                val names = value.filterIsInstance<String>()
                if (names.isNotEmpty()) {
                    return names.toTypedArray()
                }
            }
        }
    }
    return arrayOf("Noto Sans Regular", "Open Sans Regular")
}

private fun buildRouteGeoJson(route: RouteResponse?): String {
    val coords = route?.geometry?.coordinates.orEmpty()
    val root = buildJsonObject {
        put("type", "FeatureCollection")
        putJsonArray("features") {
            if (coords.size >= 2) {
                add(
                    buildJsonObject {
                        put("type", "Feature")
                        putJsonObject("properties") {
                            put("isFallback", route?.isFallback == true)
                        }
                        putJsonObject("geometry") {
                            put("type", "LineString")
                            putJsonArray("coordinates") {
                                coords.forEach { pt ->
                                    if (pt.size >= 2) {
                                        add(
                                            buildJsonArray {
                                                add(pt[0])
                                                add(pt[1])
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    },
                )
            }
        }
    }
    return root.toString()
}

private fun buildStopsGeoJson(
    stops: List<StopDto>,
    days: List<DayDto>,
    selectedStopId: String?,
): String {
    val dayById = days.associateBy { it.id }
    val orderedByDay = stops
        .groupBy { it.dayId }
        .mapValues { (_, list) ->
            list.sortedWith(
                compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }),
            )
        }

    val root = buildJsonObject {
        put("type", "FeatureCollection")
        putJsonArray("features") {
            orderedByDay.forEach { (dayId, dayStops) ->
                val day = dayId?.let { dayById[it] }
                val colorHex = getDayColorHex(day?.dayIndex, day?.color)

                dayStops.forEachIndexed { index, stop ->
                    val lat = stop.lat
                    val lng = stop.lng
                    if (lat != null && lng != null && lat.isFinite() && lng.isFinite()) {
                        val label = if (dayId == null) "IN" else (index + 1).toString()
                        add(
                            buildJsonObject {
                                put("type", "Feature")
                                putJsonObject("properties") {
                                    put("stopId", stop.id)
                                    put("name", stop.name)
                                    put("color", colorHex)
                                    put("label", label)
                                    put("visited", stop.visited)
                                    put("selected", stop.id == selectedStopId)
                                }
                                putJsonObject("geometry") {
                                    put("type", "Point")
                                    putJsonArray("coordinates") {
                                        add(lng)
                                        add(lat)
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
    }
    return root.toString()
}
