import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { tileUrl } from './api';
import type { Place, RouteResponse } from './types';

interface Props {
  origin: Place | null;
  destination: Place | null;
  route: RouteResponse | null;
  height?: number | string;
  onStatus?: (status: 'ok' | 'fallback') => void;
}

/**
 * 天地图底图 + 起终点 + 驾车路线。
 *
 * 加固点：StrictMode 下 effect 会执行两次，必须保证容器不残留旧实例，
 * 否则会出现两个地图叠加、瓦片请求被 abort（地图上出现灰色方块）。
 */
export function MapView({ origin, destination, route, height = '100%', onStatus }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || mapRef.current) return;

    // 上一次挂载的残留清理
    if ((host as HTMLElement & { _leaflet_id?: number })._leaflet_id) {
      host.innerHTML = '';
      delete (host as HTMLElement & { _leaflet_id?: number })._leaflet_id;
    }

    const map = L.map(host, {
      center: [34.5, 105.0],
      zoom: 4,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: false,
      inertia: true,
      inertiaDeceleration: 3000,
      inertiaMaxSpeed: 1600,
      zoomAnimation: true,
      fadeAnimation: true,
      wheelDebounceTime: 32,
      wheelPxPerZoomLevel: 90,
    });

    // 缩放控件放右下角，避开左上角标签
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const opts: L.TileLayerOptions = {
      maxZoom: 18,
      minZoom: 3,
      noWrap: true,
      bounds: L.latLngBounds([3, 73], [54, 136]),
      keepBuffer: 4,
    };

    const vec = L.tileLayer(tileUrl('vec'), opts);
    const cva = L.tileLayer(tileUrl('cva'), opts);
    vec.addTo(map);
    cva.addTo(map);

    const group = L.layerGroup().addTo(map);
    layerRef.current = group;

    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution('© 天地图');

    let failed = 0;
    let loaded = 0;
    vec.on('tileerror', () => {
      failed++;
      if (failed > 3 && loaded === 0 && onStatus) onStatus('fallback');
    });
    vec.on('tileload', () => {
      loaded++;
      if (loaded === 1 && onStatus) onStatus('ok');
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(host);

    return () => {
      ro.disconnect();
      vec.off();
      cva.off();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      delete (host as HTMLElement & { _leaflet_id?: number })._leaflet_id;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 起终点与路线变化时重绘
  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const pts: [number, number][] = [];

    const pin = (color: string) =>
      L.divIcon({
        className: 'map-pin',
        html: `<span style="--pin:${color}"></span>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

    if (origin) {
      const ll: [number, number] = [origin.lat, origin.lon];
      L.marker(ll, { icon: pin('#f0a500'), zIndexOffset: 400 })
        .bindTooltip(`出发地 · ${origin.name}`, { direction: 'top', offset: [0, -8] })
        .addTo(group);
      pts.push(ll);
    }

    if (destination) {
      const ll: [number, number] = [destination.lat, destination.lon];
      L.marker(ll, { icon: pin('#0e7c6b'), zIndexOffset: 400 })
        .bindTooltip(`目的地 · ${destination.name}`, { direction: 'top', offset: [0, -8] })
        .addTo(group);
      pts.push(ll);
    }

    if (route?.ok && route.path && route.path.length > 1) {
      const line = route.path.map((p) => [p.lat, p.lon] as [number, number]);
      // 外层光晕 + 内层实线
      L.polyline(line, { color: '#0e7c6b', weight: 9, opacity: 0.16 }).addTo(group);
      L.polyline(line, { color: '#0e7c6b', weight: 3.5, opacity: 0.92 }).addTo(group);
      line.forEach((p) => pts.push(p));
    } else if (origin && destination) {
      L.polyline(
        [
          [origin.lat, origin.lon],
          [destination.lat, destination.lon],
        ],
        { color: '#0e7c6b', weight: 2.5, opacity: 0.55, dashArray: '7 7' }
      ).addTo(group);
    }

    if (pts.length === 1) {
      map.setView(pts[0], 9);
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 10 });
    }
  }, [origin, destination, route]);

  return <div ref={hostRef} className="map-canvas" style={{ height }} />;
}