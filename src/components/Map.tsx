import React, { useState, useEffect, useRef, useContext } from 'react';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, ZoomControl, GeoJSON, useMap, useMapEvents } from 'react-leaflet';
import Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';

import markerIcon from 'leaflet/dist/images/marker-icon.png';

import ComparisonResults from './ComparisonResults';

import { Hotspot, MapEventsHandlerProps, Result, Observation,
} from '../types';

import { calculateBounds } from '../utils/mapUtils';
import { BirdContext } from '../contexts/BirdContext';
import useMapState from './hooks/useMapState';
import useHotspots from './hooks/useHotspots';
import useDiversityRoute from './hooks/useDiversityRoute';

interface MapProps {
  extended: boolean;
  lat: number;
  lng: number;
  results: Result[];
  hoveredResultId: number | null;
}

import DiversityRouter, { type RouteGeoJSON } from './DiversityRouter';

const mapIcon = new Leaflet.Icon({
  iconUrl: markerIcon.src ?? '/markers/marker-icon.png',
  iconSize: [12, 20],
  iconAnchor: [7, 7],
  popupAnchor: [0, -7],
  tooltipAnchor: [16, -28]
});

const highlightedMapIcon = new Leaflet.Icon({
  iconUrl: markerIcon.src ?? '/markers/marker-icon.png',
  iconSize: [25, 41], // Bigger size
  });

const compareIcon = new Leaflet.Icon({
  iconUrl: markerIcon.src ?? '/markers/comparer-icon.png',
    iconSize: [12, 20],
    iconAnchor: [7, 7],
  });

const RouteDismissClickHandler = ({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) => {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const handleMapClick = () => {
      onDismiss();
    };

    map.on('click', handleMapClick);

    return () => {
      map.off('click', handleMapClick);
    };
  }, [map, visible, onDismiss]);

  return null;
};

const MapClickHandler = ({ onLocationSelected }: { onLocationSelected: (lat: number, lng: number) => void }) => {
  const map = useMapEvents({
    click(e) {
      onLocationSelected(
        e.latlng.lat,
        e.latlng.lng
      );
    },
  });
  return null;
};

const MapEventsHandler = ({
  onMoveEnd,
  onHotspotsChanged,
  setMapDist,
  setMapZoom,
  setMapBounds,
}: MapEventsHandlerProps) => {
  const map = useMap();

  const timeoutRef = useRef<NodeJS.Timeout>(null);

  const getMapState = useMapState(
    map,
    onMoveEnd,
    setMapDist,
    setMapZoom
  );

  const fetchHotspots = useHotspots(onHotspotsChanged);

  useEffect(() => {
    const update = () => {
      const { center, zoom, dist } = getMapState();
      const bounds = map.getBounds();
      setMapBounds({
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      });
      fetchHotspots(center, zoom, dist);
    };

    const handleMoveEnd = () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(update, 500);
    };

    update();

    map.on("moveend", handleMoveEnd);

    return () => {
      map.off("moveend", handleMoveEnd);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [map, getMapState, fetchHotspots]);

  return null;
};

const UpdateMapView = ({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) => {
  const map = useMap();
  useEffect(() => {
    const currentCenter = map.getCenter();
    const currentZoom = map.getZoom();
    const centerDiff =
      Math.abs(currentCenter.lat - lat) > 0.001 ||
      Math.abs(currentCenter.lng - lng) > 0.001;
    const zoomDiff = Math.abs(currentZoom - zoom) > 1e-3;

    if (centerDiff || zoomDiff) {
      map.setView([lat, lng], zoom);
    }
  }, [lat, lng, zoom, map]);
  return null;
};

const FitBounds = ({ bounds }: { bounds: [[number, number], [number, number]] | null }) => {
  const map = useMap();

  useEffect(() => {
    if (bounds) {
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bounds, map]);

  return null;
};

const MapResizeHandler = ({ expanded }: { expanded: boolean }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    const refresh = () => {
      const center = map.getCenter();
      map.invalidateSize();
      map.setView(center, map.getZoom());
    };

    const frame = requestAnimationFrame(refresh);
    const timeout = window.setTimeout(refresh, 120);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [expanded, map]);

  return null;
};

const BirdsMap: React.FC<MapProps> = ({ extended, lat, lng, results, hoveredResultId }) => {
  const { setBirds, setTaxonomies, setMapCenter, setMapBounds, mapDist, setMapDist, mapZoom, setMapZoom, setObservations, speciesObserved, taxonomiesReady, mapExpanded, setMapExpanded, setHotspotSubnationalCodes } = useContext(BirdContext);
  const [compareMode, setCompareMode] = useState(false);
  const [point1, setPoint1] = useState<{lat: number, lng: number, species: string[], locationName?: string} | null>(null);
  const [point2, setPoint2] = useState<{lat: number, lng: number, species: string[], locationName?: string} | null>(null);
  const [comparison, setComparison] = useState<{ commonBirds: string[]; uniqueToPoint1: string[]; uniqueToPoint2: string[] } | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showLocationSearch, setShowLocationSearch] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');
  const [bounds, setBounds] = useState<[[number, number], [number, number]] | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);

  useEffect(() => {
    const distinctSubnationalCodes = Array.from(
      new Set(
        hotspots
          .map((hotspot) => hotspot.subnational1Code)
          .filter((code): code is string => Boolean(code))
      )
    );

    setHotspotSubnationalCodes(distinctSubnationalCodes);
  }, [hotspots, setHotspotSubnationalCodes]);

  const observations = speciesObserved ?? [];

  /**
   * Mobile detection.
   */
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    checkIfMobile();
    window.addEventListener('resize', checkIfMobile);

    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);

  useEffect(() => {
    setBounds(calculateBounds(results));
  }, [results]);

  const {
    diversityRoute,
    routeLoading,
    routeVisible,
    disabled,
    disabledReason,
    handleDiversityRouteToggle,
    dismissRoute,
  } = useDiversityRoute({
    observations,
    taxonomiesReady,
    lat,
    lng,
    mapZoom,
    mapDist,
  });

  const handleLocationSelected = async (lat: number, lng: number) => {
    if (!compareMode) return;

    setIsLoading(true);
    try {
      if (!point1) {
        setPoint1({ lat, lng, species: [] });
        return;
      }

      if (!point2) {
        const pendingPoint2 = { lat, lng, species: [] };
        setPoint2(pendingPoint2);

        const timestamp = new Date().getTime();
        const response = await fetch(
          `/api/getComparisonResults?lat1=${point1.lat}&lng1=${point1.lng}&lat2=${lat}&lng2=${lng}&dist=10&_=${timestamp}`
        );

        if (!response.ok) {
          throw new Error(`Failed to fetch comparison birds: ${response.statusText}`);
        }

        const data = await response.json();

        const point1Species = Array.isArray(data?.point1?.species)
          ? data.point1.species.map((b: Result) => b.comName)
          : [];
        const point2Species = Array.isArray(data?.point2?.species)
          ? data.point2.species.map((b: Result) => b.comName)
          : [];

        setPoint1({
          lat: point1.lat,
          lng: point1.lng,
          species: point1Species,
          locationName: data?.point1?.locationName ?? `${point1.lat}, ${point1.lng}`,
        });
        setPoint2({
          lat,
          lng,
          species: point2Species,
          locationName: data?.point2?.locationName ?? `${lat}, ${lng}`,
        });
        setComparison(data?.comparison ?? null);
        setShowComparison(true);
        setCompareMode(false);
      }
    } catch (error) {
      console.error('Error fetching species data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const resetComparison = () => {
    setPoint1(null);
    setPoint2(null);
    setComparison(null);
    setShowComparison(false);
  };

  const mapButtonClass =
    'absolute right-[10px] z-[9999] w-[44px] h-[44px] p-0 rounded-full flex items-center justify-center border shadow-sm cursor-pointer';

  return (
    <div
      style={{
        position: 'relative',
        height: '100vh',
        width: isMobile && mapExpanded ? '94vw' : '100%',
        marginLeft: isMobile && mapExpanded
          ? 'calc(100% - 93vw)'
          : '0',
        overflow: 'hidden',
      }}
    >
      {isMobile && (
        <button
          type="button"
          onClick={() => setMapExpanded((value) => !value)}
          aria-label={mapExpanded ? 'Collapse map width' : 'Expand map to full width'}
          title={mapExpanded ? 'Collapse map' : 'Expand map'}
          className={`${mapButtonClass} left-[10px] top-[10px] bg-white text-slate-900 border-slate-200`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {mapExpanded ? (
              <>
                <path d="M15 3h6v6" />
                <path d="M14 10l7-7" />
                <path d="M9 21H3v-6" />
                <path d="M10 14l-7 7" />
              </>
            ) : (
              <>
                <path d="M9 3H3v6" />
                <path d="M3 3l7 7" />
                <path d="M15 21h6v-6" />
                <path d="M21 21l-7-7" />
              </>
            )}
          </svg>
        </button>
      )}

      <MapContainer
        {...(!extended ? { center: [lat, lng], zoom: mapZoom } : {})}
        zoomControl={false}
        zoomSnap={0.25}
        zoomDelta={0.25}
        style={{ height: "100%", width: "100%" }}
      >
        <MapResizeHandler expanded={mapExpanded} />
        <ZoomControl position="bottomright" />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
              {extended && <FitBounds bounds={bounds} />}
              <UpdateMapView lat={lat} lng={lng} zoom={mapZoom} />

              {results.map((result: Result) => (
            <Marker
              key={result.id}
                      position={[result.lat, result.lng]}
                      icon={hoveredResultId === result.subId ? highlightedMapIcon : mapIcon} // Use the highlighted icon when hovering over a marker
            >
              <Popup>
                {result.locName}
              </Popup>
            </Marker>
          )
        )}

        <MapEventsHandler
          onMoveEnd={setMapCenter}
          onHotspotsChanged={
            setHotspots
          }
          setMapDist={setMapDist}
          setMapZoom={setMapZoom}
          setMapBounds={setMapBounds}
        />

        {!compareMode && routeVisible && (
          <RouteDismissClickHandler
            visible={routeVisible}
            onDismiss={dismissRoute}
          />
        )}

        {point1 && (
          <Marker
            position={[
              point1.lat,
              point1.lng,
            ]}
            icon={compareIcon}
          >
            <Popup>
              Point 1:{' '}
              {point1.species
                ? `${point1.species.length} species`
                : 'Loading...'}
            </Popup>
          </Marker>
        )}

        {point2 && (
          <Marker
            position={[point2.lat, point2.lng]}
            icon={compareIcon}
          >
            <Popup>
              Point 2:{' '}
              {point2.species
                ? `${point2.species.length} species`
                : 'Loading...'}
            </Popup>
          </Marker>
        )}

        {hotspots.map((hotspot) => (
            <CircleMarker
              key={hotspot.locId}
                  center={[hotspot.lat, hotspot.lng]}
              radius={6}
              pathOptions={{
                color: '#d21f19',
                fillColor: '#f59342',
                fillOpacity: 0.6,
                weight: 1,
              }}
            >
              <Popup>
                <strong>
                  <a href={`https://ebird.org/hotspot/${hotspot.locId}`} target="_blank" rel="noopener noreferrer">
                    {hotspot.locName}
                  </a>
                </strong>
              </Popup>
            </CircleMarker>
          )
        )}

        {compareMode && <MapClickHandler onLocationSelected={handleLocationSelected} />}

        <button
          onClick={() => {
            setCompareMode(!compareMode);
            if (!compareMode) {
              setPoint1(null);
              setPoint2(null);
            }
          }}
          title={compareMode ? 'Cancel compare' : 'Compare locations'}
          aria-pressed={compareMode}
          className={`${mapButtonClass} top-[60px] ${
            compareMode
              ? 'bg-red-500 text-white border-red-600'
              : 'bg-white text-slate-900 border-slate-200'
          }`}
        >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M12 2C8.686 2 6 4.686 6 8c0 4.42 6 12 6 12s6-7.58 6-12c0-3.314-2.686-6-6-6z" fill={compareMode ? '#fff' : '#10b981'} />
                <circle cx="12" cy="8" r="2" fill={compareMode ? '#fff' : '#065f46'} />
                <path d="M7 11a5 5 0 1 0-2 3.9" stroke={compareMode ? 'rgba(255,255,255,0.8)' : '#10b981'} strokeWidth="0" />
          </svg>
        </button>


        <DiversityRouter
          routeVisible={routeVisible}
          loading={routeLoading}
          disabled={disabled}
          hidden={mapDist > 75}
          onToggleRoute={handleDiversityRouteToggle}
          disabledReason={disabledReason}
        />

        {diversityRoute && (
          <GeoJSON
            key={JSON.stringify(
              diversityRoute
            )}
            data={diversityRoute}

            style={(feature) => {
              if (
                feature?.properties
                  ?.type === 'route'
              ) {
                return {
                  color: '#2563eb',
                  weight: 6,
                  opacity: 0.9,
                };
              }

              return {};
            }}

            pointToLayer={(
              feature,
              latlng
            ) => {
              return Leaflet.circleMarker(
                latlng,
                {
                  radius: 10,
                  color: '#1d4ed8',
                  fillColor: '#60a5fa',
                  fillOpacity: 1,
                  weight: 3,
                }
              );
            }}

            onEachFeature={(
              feature,
              layer
            ) => {
              layer.on('click', (event) => {
                event.originalEvent?.stopPropagation?.();
              });

              if (
                feature.properties
                  ?.type ===
                'location'
              ) {
                const {
                  index,
                  locName,
                  locId,
                  speciesCount,
                  combinedSpeciesCount,
                } =
                  feature.properties;

                layer.bindPopup(`
                  <div>
                    <strong>
                      ${index}. ${locName ?? ''}
                    </strong>

                    <br />

                    ${speciesCount ?? 0} species at this location

                    <br />

                    <strong>
                      ${combinedSpeciesCount ?? 0}
                      combined species
                    </strong>

                    <br />

                    <a
                      href="https://ebird.org/hotspot/${locId}"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View hotspot
                    </a>
                  </div>
                `);
              }
            }}
          />
        )}

        <div>
          <button
              onClick={() => setShowLocationSearch((s) => !s)}
            aria-label="Open location search"
            className={`${mapButtonClass} top-[10px] bg-white text-slate-900 border-slate-200`}
          >
              <svg width="18" height="18" viewBox="0 0 512 512" fill="currentColor" aria-hidden>
                <path d="M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0S416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z" />
            </svg>
          </button>

          {showLocationSearch && (
            <div
              className={`${
                isMobile
                  ? 'left-1/2 -translate-x-1/2 w-[90%]'
                  : 'right-[10px] w-[300px]'
              } absolute top-[110px] z-[9999] bg-white p-2 rounded-md shadow-lg`}
            >
              <form
                  onSubmit={async (e) => {
                  e.preventDefault();
                    const searchValue = locationQuery.trim();
                    if (!searchValue) return;
                  try {
                    const timestamp =
                      new Date().getTime();
                    const response =
                      await fetch(
                        `/api/osNominatim?location=${encodeURIComponent(
                          searchValue
                        )}&_=${timestamp}`
                      );

                    if (!response.ok) {
                        console.warn(`Location not found for: ${searchValue}`);
                      return;
                    }
                    const { lat, lon } = await response.json();
                    const parsedLat = Number(lat);
                    const parsedLng = Number(lon);
                    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
                      return;
                    }
                    setBirds({});
                    setTaxonomies({});
                    setObservations([]);
                    setMapCenter({ lat: parsedLat, lng: parsedLng });
                    setMapZoom(12);
                    setShowLocationSearch(false);
                    setLocationQuery('');
                  } catch (err) {
                      console.error('Error searching location from map:', err);
                  }
                }}
              >
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                        autoFocus
                        value={locationQuery}
                        onChange={(e) => setLocationQuery(e.target.value)}
                      placeholder="Go to place"
                      aria-label="Location"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={
                      !locationQuery.trim()
                    }
                    className="px-3 py-2 rounded-md bg-emerald-500 text-white"
                  >
                    Go
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </MapContainer>

          {showComparison && point1 && point2 && (
          <ComparisonResults
            point1={point1}
            point2={point2}
            comparison={comparison ?? undefined}
            onClose={resetComparison}
          />
        )}
    </div>
  );
};

export default BirdsMap;
