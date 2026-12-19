"use client";

import React, { useContext, useEffect, useRef, useState } from "react";
import Recordings from "./Recordings";
import BirdTree from "./BirdTree";
import { BirdContext, Recording } from "../contexts/BirdContext";

interface Props {
    birds: Record<string, string>;
    mapCenter?: { lat?: number; lng?: number } | null;
    taxonomies: Record<string, string>;
    taxonomiesReady: boolean;
}

interface RecordingGroup {
    name: string;
    recordings: Recording[];
}

const RecordingList: React.FC<Props> = ({ birds, mapCenter, taxonomies, taxonomiesReady }) => {
    const {
        recordings,
        setRecordings,
        selectedSpecies,
        setSelectedSpecies,
        pageRec,
        setPageRec,
        hotspotSubnationalCodes
    } = useContext(BirdContext);

    const PAGE_SIZE =
        Number(process.env.NEXT_PUBLIC_SONGBOOK_PAGE_SIZE) || 5;

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [autoPlaySpecies, setAutoPlaySpecies] = useState<string | null>(null);
    const [autoPlayRequest, setAutoPlayRequest] = useState(0);
    const [playingSpecies, setPlayingSpecies] = useState<string | null>(null);
    const selectedSpeciesRef = useRef(selectedSpecies);

    const birdNames = Object.keys(birds || {});

    useEffect(() => {
        selectedSpeciesRef.current = selectedSpecies;
    }, [selectedSpecies]);

    useEffect(() => {
        if (hotspotSubnationalCodes.length > 0) return;

        setAutoPlaySpecies(null);
        setPlayingSpecies(null);
    }, [hotspotSubnationalCodes.length]);

    useEffect(() => {
        if (!birdNames.length) return;

        let cancelled = false;

        const loadPage = async () => {
            const names = [...birdNames].reverse();
            const start = pageRec * PAGE_SIZE;

            const pageNames = names.slice(start, start + PAGE_SIZE);
            const currentSelectedSpecies = selectedSpeciesRef.current;
            const namesToLoad = [
                ...new Set([
                    ...pageNames,
                    ...(currentSelectedSpecies !== "All Species"
                        ? [currentSelectedSpecies]
                        : [])
                ])
            ];

            const namesToFetch = namesToLoad.filter(
                (name) => !(name in recordings)
            );

            if (namesToFetch.length === 0) return;

            setLoading(true);
            setError(null);

            try {
                const queries = namesToFetch.map((name) => ({
                    name,
                    code: birds[name],
                    lat: mapCenter?.lat,
                    lon: mapCenter?.lng
                }));

                const proxyRes = await fetch("/api/xenoRecordings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(queries)
                });

                if (!proxyRes.ok) {
                    throw new Error(`HTTP ${proxyRes.status}`);
                }

                const jr = await proxyRes.json();
                const results = jr.results || {};

                const out: Record<string, Recording[]> = {};

                for (const name of namesToFetch) {
                    out[name] = (results[name] || []).slice(0, 1);
                }

                if (!cancelled) {
                    setRecordings((prev) => ({
                        ...prev,
                        ...out
                    }));
                }
            } catch (err) {
                if (!cancelled) {
                    setError((err as Error).message || "Error fetching recordings");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadPage();

        return () => {
            cancelled = true;
        };
    }, [pageRec, birds, mapCenter?.lat, mapCenter?.lng]);

    const fetchSpeciesRecordings = async (species: string): Promise<Recording[]> => {
        const query = {
            name: species,
            code: birds[species],
            lat: mapCenter?.lat,
            lon: mapCenter?.lng
        };

        const proxyRes = await fetch("/api/xenoRecordings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify([query])
        });

        if (!proxyRes.ok) {
            throw new Error(`HTTP ${proxyRes.status}`);
        }

        const jr = await proxyRes.json();
        const results = jr.results || {};
        const speciesRecordings = (results[species] || []).slice(0, 1);

        setRecordings((prev) => ({
            ...prev,
            [species]: speciesRecordings
        }));

        return speciesRecordings;
    };

    const onSelectSpecies = async (species: string) => {
        setSelectedSpecies(species);
        setAutoPlaySpecies(null);

        if (species === "All Species") return;
        if (species in recordings) return;

        setLoading(true);
        setError(null);

        try {
            await fetchSpeciesRecordings(species);
        } catch (err) {
            setError((err as Error).message || "Error fetching recordings");
        } finally {
            setLoading(false);
        }
    };

    const onSelectTreeBird = async (species: string, shouldPlay: boolean): Promise<boolean> => {
        setSelectedSpecies(species);

        if (!shouldPlay) {
            setAutoPlaySpecies(null);
            setPlayingSpecies(null);
            return true;
        }

        setAutoPlaySpecies(species);
        setAutoPlayRequest((request) => request + 1);

        if (species in recordings) {
            return (recordings[species] || []).length > 0;
        }

        setLoading(true);
        setError(null);

        try {
            const speciesRecordings = await fetchSpeciesRecordings(species);
            return speciesRecordings.length > 0;
        } catch (err) {
            const message = (err as Error).message || "Error fetching recordings";
            setError(message);
            throw new Error(message);
        } finally {
            setLoading(false);
        }
    };

    const onPlaybackStateChange = (species: string, isPlaying: boolean) => {
        setPlayingSpecies((currentSpecies) => {
            if (isPlaying) return species;
            return currentSpecies === species ? null : currentSpecies;
        });
    };

    const names = [...birdNames].reverse();

    const sortedSpecies = [...Object.keys(birds || {})].sort((a, b) => {
        const lastWord = (value: string) =>
            value.trim().split(/\s+/).filter(Boolean).slice(-1)[0]?.toLowerCase() || "";
        const firstWord = (value: string) =>
            value.trim().split(/\s+/).filter(Boolean)[0] || "";

        return (
            lastWord(a).localeCompare(lastWord(b)) ||
            firstWord(a).localeCompare(firstWord(b)) ||
            a.localeCompare(b)
        );
    });

    const visibleNames =
        selectedSpecies !== "All Species"
            ? names.filter((name) => name === selectedSpecies)
            : names.slice(0, (pageRec + 1) * PAGE_SIZE);

    const visibleRecordings: RecordingGroup[] = visibleNames.map((name) => ({
        name,
        recordings: recordings[name] || []
    }));

    return (
        <div>
            <div style={{ marginBottom: 12 }}>
                <select
                    value={selectedSpecies}
                    onChange={(e) => onSelectSpecies(e.target.value)}
                    style={{ marginBottom: 8, padding: 8 }}
                >
                    <option value="All Species">All Species</option>
                    {sortedSpecies.map((species) => (
                        <option key={species} value={species}>
                            {species}
                        </option>
                    ))}
                </select>
                {hotspotSubnationalCodes.length > 0 && (
                    <span className="ml-2 inline-flex align-middle" style={{ marginBottom: 8 }}>
                        <BirdTree
                            observedBirds={birds}
                            taxonomies={taxonomies}
                            taxonomiesReady={taxonomiesReady}
                            playingSpecies={playingSpecies}
                            onSelectBird={onSelectTreeBird}
                        />
                    </span>
                )}
            </div>

            {error && <p style={{ color: "red" }}>{error}</p>}

            {birdNames.length > 0 && (
                <Recordings
                    recordings={visibleRecordings}
                    loading={loading}
                    autoPlaySpecies={
                        hotspotSubnationalCodes.length > 0 ? autoPlaySpecies : null
                    }
                    autoPlayRequest={autoPlayRequest}
                    onPlaybackStateChange={onPlaybackStateChange}
                />
            )}

            {selectedSpecies === "All Species" &&
                birdNames.length > (pageRec + 1) * PAGE_SIZE && (
                    <div style={{ textAlign: "center", marginTop: 12 }}>
                        <button
                            onClick={() => setPageRec((p) => p + 1)}
                            disabled={loading}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-400 hover:text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:text-white dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
                        >
                            {loading ? "Loading…" : "Load More"}
                        </button>
                    </div>
                )}
        </div>
    );
};

export default RecordingList;
