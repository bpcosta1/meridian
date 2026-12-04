export interface CuratedDestination {
  name: string;
  country: string;
  tagline: string;
  lat: number;
  lng: number;
  suggestedDays: number;
  imageUrl: string;
  gradientStart: string;
  gradientEnd: string;
}

export const AUTH_HERO_IMAGE_URL =
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1400&q=80";

export const HOME_HERO_IMAGE_URL =
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1400&q=80";

export const CURATED_DESTINATIONS: CuratedDestination[] = [
  {
    name: "Lisbon",
    country: "Portugal",
    tagline: "Tram 28 hills, Atlantic miradouros & pasteis",
    lat: 38.7223,
    lng: -9.1393,
    suggestedDays: 4,
    imageUrl:
      "https://images.unsplash.com/photo-1513735492246-483525079686?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#1E3A5F",
    gradientEnd: "#38BDF8",
  },
  {
    name: "Dolomites",
    country: "Italy",
    tagline: "Alpine ridges, rifugios & turquoise lakes",
    lat: 46.5405,
    lng: 12.1357,
    suggestedDays: 5,
    imageUrl:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#1F3A3D",
    gradientEnd: "#47797D",
  },
  {
    name: "Kyoto",
    country: "Japan",
    tagline: "Cedar shrines, matcha alleys & bamboo groves",
    lat: 35.0116,
    lng: 135.7681,
    suggestedDays: 4,
    imageUrl:
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#3B1D38",
    gradientEnd: "#B4536A",
  },
  {
    name: "Paris",
    country: "France",
    tagline: "Seine walks, bakeries & golden hour rooftops",
    lat: 48.8566,
    lng: 2.3522,
    suggestedDays: 4,
    imageUrl:
      "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#352F44",
    gradientEnd: "#D99B66",
  },
  {
    name: "Reykjavik",
    country: "Iceland",
    tagline: "Glacier lagoons, basalt cliffs & hot springs",
    lat: 64.1466,
    lng: -21.9426,
    suggestedDays: 5,
    imageUrl:
      "https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#0F2B3C",
    gradientEnd: "#2DD4BF",
  },
  {
    name: "Cappadocia",
    country: "Turkey",
    tagline: "Sunrise balloons over volcanic fairy chimneys",
    lat: 38.6431,
    lng: 34.8289,
    suggestedDays: 3,
    imageUrl:
      "https://images.unsplash.com/photo-1641128324972-af3212f0f6bd?auto=format&fit=crop&w=1000&q=80",
    gradientStart: "#4A2511",
    gradientEnd: "#E07A5F",
  },
];

const FALLBACK_TRIP_COVERS = [
  "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80",
];

function javaStringHashCode(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function coverUrlForTrip(
  title: string,
  destination?: string | null,
  coverImageUrl?: string | null,
): string {
  if (coverImageUrl && coverImageUrl.trim().length > 0) {
    return coverImageUrl;
  }
  const hay = `${title.toLowerCase()} ${(destination ?? "").toLowerCase()}`;
  const matched = CURATED_DESTINATIONS.find(
    (dest) => hay.includes(dest.name.toLowerCase()) || hay.includes(dest.country.toLowerCase()),
  );
  if (matched) {
    return matched.imageUrl;
  }
  const seed = javaStringHashCode(hay);
  return FALLBACK_TRIP_COVERS[seed % FALLBACK_TRIP_COVERS.length] ?? FALLBACK_TRIP_COVERS[0]!;
}
