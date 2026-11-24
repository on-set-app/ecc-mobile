// ON-SET — local Expo module (production round 2, decision 8).
//
// The location picker's search bar on iOS. MKLocalSearch is free, needs no
// key, and searches the same Apple Maps data as the map the producer is
// looking at. The request is biased to the region the JS side passes (the
// visible map, widened to at least a city), and answers with at most `limit`
// plain results: { name, subtitle, lat, lng }. "No results" is an empty list,
// not an error; anything else rejects and the JS side shows a quiet message.
//
// Android and every runtime without this module (Expo Go, web, Jest) use the
// expo-location geocoder instead — see src/lib/place-search-client.ts.

import ExpoModulesCore
import MapKit

internal struct SearchRegion: Record {
  @Field var latitude: Double = 26.8
  @Field var longitude: Double = 30.8
  @Field var latitudeDelta: Double = 10
  @Field var longitudeDelta: Double = 12.5
}

internal final class PlaceSearchFailedException: GenericException<String> {
  override var reason: String {
    "Place search failed: \(param)"
  }
}

/// A result in plain values, so it can leave the main actor.
internal struct FoundPlace: Sendable {
  let name: String
  let subtitle: String
  let latitude: Double
  let longitude: Double
}

public final class PlaceSearchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlaceSearch")

    AsyncFunction("searchAsync") { (query: String, region: SearchRegion, limit: Int) -> [[String: Any]] in
      let places = try await PlaceSearcher.search(
        query: query,
        latitude: region.latitude,
        longitude: region.longitude,
        latitudeDelta: region.latitudeDelta,
        longitudeDelta: region.longitudeDelta,
        limit: limit
      )
      return places.map { place -> [String: Any] in
        [
          "name": place.name,
          "subtitle": place.subtitle,
          "lat": place.latitude,
          "lng": place.longitude
        ]
      }
    }
  }
}

/// MapKit work stays on the main actor.
@MainActor
internal enum PlaceSearcher {
  static func search(
    query: String,
    latitude: Double,
    longitude: Double,
    latitudeDelta: Double,
    longitudeDelta: Double,
    limit: Int
  ) async throws -> [FoundPlace] {
    let request = MKLocalSearch.Request()
    request.naturalLanguageQuery = query
    request.region = MKCoordinateRegion(
      center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
      span: MKCoordinateSpan(latitudeDelta: latitudeDelta, longitudeDelta: longitudeDelta)
    )
    request.resultTypes = [.address, .pointOfInterest]

    // Held in a local for the whole await, so the search is not released
    // while it runs.
    let search = MKLocalSearch(request: request)
    let response: MKLocalSearch.Response
    do {
      response = try await search.start()
    } catch let error as MKError where error.code == .placemarkNotFound {
      return []
    } catch {
      throw PlaceSearchFailedException(error.localizedDescription)
    }

    return response.mapItems.prefix(max(0, limit)).compactMap(found)
  }

  private static func found(_ item: MKMapItem) -> FoundPlace? {
    let placemark = item.placemark
    let coordinate = placemark.coordinate
    guard CLLocationCoordinate2DIsValid(coordinate) else {
      return nil
    }
    let name = (item.name ?? placemark.name ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard !name.isEmpty else {
      return nil
    }
    return FoundPlace(
      name: name,
      subtitle: subtitle(for: placemark, excluding: name),
      latitude: coordinate.latitude,
      longitude: coordinate.longitude
    )
  }

  /// "26th of July St, Zamalek, Cairo": street, district, city, region — each once, never the name again.
  private static func subtitle(for placemark: MKPlacemark, excluding name: String) -> String {
    let street = [placemark.subThoroughfare, placemark.thoroughfare]
      .compactMap { $0 }
      .joined(separator: " ")
    let candidates: [String?] = [street, placemark.subLocality, placemark.locality, placemark.administrativeArea]
    var seen: Set<String> = [name.lowercased()]
    var parts: [String] = []
    for candidate in candidates {
      guard let part = candidate?.trimmingCharacters(in: .whitespacesAndNewlines), !part.isEmpty else {
        continue
      }
      let key = part.lowercased()
      if seen.contains(key) {
        continue
      }
      seen.insert(key)
      parts.append(part)
    }
    return parts.joined(separator: ", ")
  }
}
