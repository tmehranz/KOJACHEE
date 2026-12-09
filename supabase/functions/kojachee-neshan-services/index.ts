const allowedOrigins = new Set([
  "https://tmehranz.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && allowedOrigins.has(origin) ? origin : "https://tmehranz.github.io";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function coordinate(value: unknown): { lat: number; lon: number } | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin is not allowed." }, 403, origin);
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin is not allowed." }, 403, origin);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const neshanKey = Deno.env.get("NESHAN_SERVICE_KEY");
    const authorization = req.headers.get("authorization");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Supabase server configuration is incomplete.", code: "SUPABASE_CONFIG_MISSING" }, 503, origin);
    }

    // Publishable keys are not JWTs. The function therefore validates the project's
    // public apikey itself; authenticated user JWTs are verified separately below.
    const requestApiKey = req.headers.get("apikey") || "";
    const configuredPublishableKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
      || "sb_publishable_Xk-kFY_E5SAj3MxRHLYc5Q_Fl_OrZIu";
    const allowedApiKeys = new Set([anonKey, configuredPublishableKey]);
    if (!requestApiKey || !allowedApiKeys.has(requestApiKey)) {
      return json({ error: "Invalid KOJACHEE application API key.", code: "INVALID_API_KEY" }, 401, origin);
    }

    const requestBody = await req.json();
    const action = String(requestBody?.action || "");
    // Low-cost discovery and ordinary routing are available without registration.
    // Expensive analysis endpoints remain account-only to protect the provider quota.
    const publicActions = new Set([
      "search", "reverse", "geocode", "nearby", "directions",
      "pedestrian_directions", "direction_no_traffic", "direction_typical",
      "optimize_stops", "distance_matrix",
    ]);

    let authenticatedUserId: string | null = null;
    if (authorization?.startsWith("Bearer ") && !authorization.slice(7).startsWith("sb_publishable_")) {
      const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
        headers: { apikey: anonKey, Authorization: authorization },
        signal: AbortSignal.timeout(10000),
      });
      if (userResponse.ok) {
        const user = await userResponse.json();
        if (user?.id && user?.is_anonymous !== true) authenticatedUserId = String(user.id);
      }
    }

    if (!authenticatedUserId && !publicActions.has(action)) {
      return json({ error: "Sign in to use this advanced map analysis service.", code: "AUTH_REQUIRED" }, 401, origin);
    }

    if (!neshanKey) {
      return json({
        error: "Neshan service key has not been configured on the server.",
        code: "NESHAN_SERVICE_KEY_MISSING",
        setup: "Add NESHAN_SERVICE_KEY under Supabase Edge Functions > Secrets.",
      }, 503, origin);
    }

    let neshanUrl: URL;
    let upstreamMethod = "GET";
    let upstreamBody: string | null = null;

    if (action === "directions") {
      const start = coordinate(requestBody.origin);
      const end = coordinate(requestBody.destination);
      const mode = requestBody.travelMode === "motorcycle" ? "motorcycle" : requestBody.travelMode === "car" ? "car" : "";
      if (!start || !end || !mode) return json({ error: "Invalid direction coordinates or travel mode." }, 400, origin);
      const url = new URL("https://api.neshan.org/v4/direction");
      url.searchParams.set("type", mode);
      url.searchParams.set("origin", start.lat + "," + start.lon);
      url.searchParams.set("destination", end.lat + "," + end.lon);
      const waypoints = Array.isArray(requestBody.waypoints) ? requestBody.waypoints.slice(0, 4).map(coordinate) : [];
      if (waypoints.some(point => !point)) return json({ error: "One or more waypoints are invalid." }, 400, origin);
      if (waypoints.length) url.searchParams.set("waypoints", waypoints.map(point => point!.lat + "," + point!.lon).join("|"));
      url.searchParams.set("alternative", requestBody.alternatives === false || waypoints.length > 0 ? "false" : "true");
      url.searchParams.set("avoidTrafficZone", requestBody.avoidTrafficZone === true ? "true" : "false");
      url.searchParams.set("avoidOddEvenZone", requestBody.avoidOddEvenZone === true ? "true" : "false");
      neshanUrl = url;
    } else if (action === "search") {
      const term = String(requestBody?.term || "").trim();
      const center = coordinate(requestBody?.center);
      if (!term || term.length > 120 || !center) return json({ error: "Search term or center coordinates are invalid." }, 400, origin);
      const q = { term, center: { latitude: center.lat, longitude: center.lon } };
      neshanUrl = new URL("https://api.neshan.org/v3/search");
      neshanUrl.searchParams.set("q", JSON.stringify(q));
    } else if (action === "reverse") {
      const point = coordinate(requestBody.point);
      if (!point) return json({ error: "Reverse-geocoding coordinates are invalid." }, 400, origin);
      neshanUrl = new URL("https://api.neshan.org/v5/reverse");
      neshanUrl.searchParams.set("lat", String(point.lat));
      neshanUrl.searchParams.set("lng", String(point.lon));
    } else if (action === "nearby") {
      const point = coordinate(requestBody.point);
      const layer = String(requestBody.layer || "");
      const allowedLayers = new Set([
        "airport", "bank", "cafe", "cafe_restaurant", "campground", "clinic", "entertainment",
        "garden", "health_complex", "helal_ahmar", "historical", "hospital", "hotel",
        "interests", "lodging", "lodging_tourist", "natural_feature", "park", "parking",
        "bus_station", "metro_entrance", "post_office", "restaurant", "traffic_police",
        "train_station", "transit_station", "shopping_mall", "temporary_accommodation",
        "water_park",
      ]);
      const radius = Math.max(100, Math.min(10000, Math.round(Number(requestBody.searchRadius) || 2500)));
      if (!point || !allowedLayers.has(layer)) return json({ error: "Invalid nearby-search location or layer." }, 400, origin);
      neshanUrl = new URL("https://api.neshan.org/v1/nearby");
      neshanUrl.searchParams.set("location", point.lat + "," + point.lon);
      neshanUrl.searchParams.set("layer", layer);
      neshanUrl.searchParams.set("searchRadius", String(radius));
    } else if (action === "geocode") {
      const address = String(requestBody?.address || "").trim();
      if (!address || address.length > 240) return json({ error: "Address is invalid." }, 400, origin);
      const query: Record<string, unknown> = { address };
      if (typeof requestBody.province === "string" && requestBody.province.trim()) query.province = requestBody.province.trim().slice(0, 80);
      if (typeof requestBody.city === "string" && requestBody.city.trim()) query.city = requestBody.city.trim().slice(0, 80);
      const center = coordinate(requestBody.center);
      if (center) query.location = { latitude: center.lat, longitude: center.lon };
      neshanUrl = new URL("https://api.neshan.org/geocoding/v1");
      neshanUrl.searchParams.set("json", JSON.stringify(query));
    } else if (action === "direction_no_traffic" || action === "direction_typical" || action === "pedestrian_directions") {
      const start = coordinate(requestBody.origin);
      const end = coordinate(requestBody.destination);
      const waypoints = Array.isArray(requestBody.waypoints) ? requestBody.waypoints.slice(0, 4).map(coordinate) : [];
      if (!start || !end || waypoints.some(point => !point)) return json({ error: "Invalid direction coordinates or waypoints." }, 400, origin);
      if (action === "pedestrian_directions") {
        neshanUrl = new URL("https://api.neshan.org/v1/direction");
        neshanUrl.searchParams.set("type", "pedestrian");
      } else {
        if (requestBody.travelMode === "motorcycle") return json({ error: "This Neshan route strategy currently supports cars only." }, 400, origin);
        neshanUrl = new URL(action === "direction_no_traffic" ? "https://api.neshan.org/v4/direction/no-traffic" : "https://api.neshan.org/v1/direction/typical");
        neshanUrl.searchParams.set("type", "car");
      }
      neshanUrl.searchParams.set("origin", start.lat + "," + start.lon);
      neshanUrl.searchParams.set("destination", end.lat + "," + end.lon);
      if (waypoints.length) neshanUrl.searchParams.set("waypoints", waypoints.map(point => point!.lat + "," + point!.lon).join("|"));
      neshanUrl.searchParams.set("avoidTrafficZone", requestBody.avoidTrafficZone === true ? "true" : "false");
      neshanUrl.searchParams.set("avoidOddEvenZone", requestBody.avoidOddEvenZone === true ? "true" : "false");
      neshanUrl.searchParams.set("alternative", requestBody.alternatives === true ? "true" : "false");
    } else if (action === "direction_historical") {
      const start = coordinate(requestBody.origin);
      const end = coordinate(requestBody.destination);
      const routingType = requestBody.routingType === "ArriveAt" ? "ArriveAt" : "DepartAt";
      const dateTime = String(requestBody.dateTime || "");
      const parsedTime = new Date(dateTime);
      if (!start || !end || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(dateTime) || !Number.isFinite(parsedTime.getTime()) || parsedTime.getTime() < Date.now() - 60000 || parsedTime.getTime() > Date.now() + 7 * 86400000) {
        return json({ error: "Invalid route coordinates or schedule. Predictive routing accepts the current time through seven days ahead." }, 400, origin);
      }
      neshanUrl = new URL("https://api.neshan.org/v1/direction/historical");
      neshanUrl.searchParams.set("origin", start.lat + "," + start.lon);
      neshanUrl.searchParams.set("destination", end.lat + "," + end.lon);
      neshanUrl.searchParams.set("routingType", routingType);
      neshanUrl.searchParams.set("dateTime", dateTime);
      neshanUrl.searchParams.set("avoidTrafficZone", requestBody.avoidTrafficZone === true ? "true" : "false");
      neshanUrl.searchParams.set("alternative", requestBody.alternatives === true ? "true" : "false");
    } else if (action === "optimize_stops") {
      const points = Array.isArray(requestBody.points) ? requestBody.points.map(coordinate) : [];
      if (points.length < 2 || points.length > 12 || points.some(point => !point)) {
        return json({ error: "Stop optimization requires between 2 and 12 valid coordinates." }, 400, origin);
      }
      neshanUrl = new URL("https://api.neshan.org/v3/trip");
      neshanUrl.searchParams.set("waypoints", points.map(point => point!.lat + "," + point!.lon).join("|"));
      neshanUrl.searchParams.set("roundTrip", requestBody.roundTrip === true ? "true" : "false");
      neshanUrl.searchParams.set("sourceIsAnyPoint", requestBody.sourceIsAnyPoint === true ? "true" : "false");
      neshanUrl.searchParams.set("lastIsAnyPoint", requestBody.lastIsAnyPoint === true ? "true" : "false");
    } else if (action === "distance_matrix") {
      const origins = Array.isArray(requestBody.origins) ? requestBody.origins.map(coordinate) : [];
      const destinations = Array.isArray(requestBody.destinations) ? requestBody.destinations.map(coordinate) : [];
      const vehicle = requestBody.travelMode === "motorcycle" ? "motorcycle" : "car";
      if (origins.length < 1 || origins.length > 10 || destinations.length < 1 || destinations.length > 10 || origins.some(point => !point) || destinations.some(point => !point)) {
        return json({ error: "Distance matrix accepts 1–10 valid origins and 1–10 valid destinations per request." }, 400, origin);
      }
      neshanUrl = new URL(requestBody.traffic === false ? "https://api.neshan.org/v1/distance-matrix/no-traffic" : "https://api.neshan.org/v1/distance-matrix");
      neshanUrl.searchParams.set("type", vehicle);
      neshanUrl.searchParams.set("origins", origins.map(point => point!.lat + "," + point!.lon).join("|"));
      neshanUrl.searchParams.set("destinations", destinations.map(point => point!.lat + "," + point!.lon).join("|"));
    } else if (action === "isochrone") {
      const point = coordinate(requestBody.point);
      const time = Number(requestBody.timeMinutes);
      const distance = Number(requestBody.distanceKm);
      const hasTime = Number.isFinite(time) && time >= 1 && time <= 180;
      const hasDistance = Number.isFinite(distance) && distance >= 0.1 && distance <= 100;
      if (!point || hasTime === hasDistance) {
        return json({ error: "Isochrone requires a valid center and exactly one of timeMinutes (1–180) or distanceKm (0.1–100)." }, 400, origin);
      }
      neshanUrl = new URL("https://api.neshan.org/v1/isochrone");
      neshanUrl.searchParams.set("location", point.lat + "," + point.lon);
      if (hasTime) neshanUrl.searchParams.set("time", String(time));
      if (hasDistance) neshanUrl.searchParams.set("distance", String(distance));
      neshanUrl.searchParams.set("polygon", requestBody.polygon === false ? "false" : "true");
      neshanUrl.searchParams.set("denoise", String(Math.max(0, Math.min(1, Number(requestBody.denoise) || 0.3))));
    } else if (action === "map_matching") {
      const points = Array.isArray(requestBody.points) ? requestBody.points.map(coordinate) : [];
      if (points.length < 2 || points.length > 1000 || points.some(point => !point)) {
        return json({ error: "Map matching requires between 2 and 1000 valid GPS coordinates." }, 400, origin);
      }
      neshanUrl = new URL("https://api.neshan.org/v3/map-matching");
      upstreamMethod = "POST";
      upstreamBody = JSON.stringify({ path: points.map(point => point!.lat + "," + point!.lon).join("|") });
    } else {
      return json({ error: "Unsupported Neshan action.", code: "ACTION_NOT_SUPPORTED" }, 400, origin);
    }

    // Signed-in users receive a per-account quota; public visitors receive a stricter
    // per-network quota keyed by a one-way hash of the gateway-provided client IP.
    const quotaRpc = authenticatedUserId
      ? "consume_map_neshan_quota"
      : "consume_public_map_neshan_quota";
    let quotaArgs: Record<string, unknown>;
    if (authenticatedUserId) {
      quotaArgs = { p_user_id: authenticatedUserId, p_limit: 50 };
    } else {
      const forwarded = req.headers.get("cf-connecting-ip")
        || req.headers.get("x-real-ip")
        || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
        || "shared-anonymous";
      const hmacKey = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(serviceRoleKey),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const digest = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(forwarded));
      const clientHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      quotaArgs = { p_client_hash: clientHash, p_limit: 20 };
    }
    const quotaResponse = await fetch(supabaseUrl + "/rest/v1/rpc/" + quotaRpc, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(quotaArgs),
      signal: AbortSignal.timeout(10000),
    });
    if (!quotaResponse.ok) {
      return json({ error: "Neshan request quota could not be checked.", code: "QUOTA_SERVICE_ERROR" }, 503, origin);
    }
    const allowed = await quotaResponse.json();
    if (allowed !== true) return json({ error: "Map request limit reached. Please retry in the next minute.", code: "RATE_LIMITED" }, 429, origin);

    const upstream = await fetch(neshanUrl, {
      method: upstreamMethod,
      headers: {
        "Api-Key": neshanKey,
        Accept: "application/json",
        ...(upstreamBody ? { "Content-Type": "application/json" } : {}),
      },
      ...(upstreamBody ? { body: upstreamBody } : {}),
      signal: AbortSignal.timeout(18000),
    });
    const text = await upstream.text();
    let data: unknown;
    try { data = JSON.parse(text); } catch { data = { message: text.slice(0, 500) }; }
    return json({
      ok: upstream.ok,
      status: upstream.status,
      action,
      data,
    }, upstream.ok ? 200 : (upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502), origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected Neshan proxy error.";
    const status = message.includes("timed out") || message.includes("Timeout") ? 504 : 500;
    return json({ error: "Neshan map service request failed.", detail: message.slice(0, 180) }, status, req.headers.get("origin"));
  }
});
