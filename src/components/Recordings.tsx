"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { recordingAudioUrl } from "../utils/xeno";

type Recording = { q?: string; type?: string };

interface RecordingGroup {
    name: string;
    recordings: Recording[];
}

interface Props {
    recordings: RecordingGroup[];
    loading?: boolean;
    autoPlaySpecies?: string | null;
    autoPlayRequest?: number;
    onPlaybackStateChange?: (species: string, isPlaying: boolean) => void;
}

const Recordings: React.FC<Props> = ({
    recordings,
    loading,
    autoPlaySpecies,
    autoPlayRequest = 0,
    onPlaybackStateChange,
}) => {
    const activeAudioRef = useRef<HTMLAudioElement | null>(null);
    const [autoplayMessage, setAutoplayMessage] = useState<string | null>(null);
    const setActiveAudioRef = useCallback((audio: HTMLAudioElement | null) => {
        if (activeAudioRef.current && activeAudioRef.current !== audio) {
            activeAudioRef.current.pause();
        }
        activeAudioRef.current = audio;
    }, []);

    useEffect(() => {
        setAutoplayMessage(null);
    }, [autoPlayRequest, autoPlaySpecies]);

    return (
        <>
            {recordings.map(({ name, recordings }) => (
                <section key={name} style={{ marginBottom: 24 }}>
                    <h3
                        className="bg-slate-100 p-2 capitalize font-semibold text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    >
                        {name}
                    </h3>

                    {loading && recordings.length === 0 ? (
                        <div style={{ color: "#666" }}>
                            Loading recordings…
                        </div>
                    ) : recordings.length > 0 ? (
                        recordings.map((rec) => {
                            const r = rec as Record<string, unknown>;
                            const shouldAutoPlay =
                                name === autoPlaySpecies && autoPlayRequest > 0;

                            const file =
                                typeof r.file === "string"
                                    ? r.file
                                    : typeof r["file-name"] === "string"
                                    ? (r["file-name"] as string)
                                    : undefined;

                            const src =
                                recordingAudioUrl(rec) || file || null;
                            const pageUrl =
                                typeof r.id === "string" ||
                                typeof r.id === "number"
                                    ? `https://www.xeno-canto.org/${r.id}`
                                    : typeof r.url === "string"
                                    ? r.url
                                    : "#";

                            const loc = typeof r.loc === "string" ? r.loc : "";
                            const recorder =
                                typeof r.recorder === "string" ? r.recorder : "";
                            const country =
                                typeof r.country === "string" ? r.country : "";
                            const date =
                                typeof r.date === "string" ? r.date : "";

                            return (
                                <div
                                    key={`${String(r.id ?? JSON.stringify(r))}-${shouldAutoPlay ? autoPlayRequest : 0}`}
                                    style={{
                                        border: "1px solid #eee",
                                        padding: 8,
                                        marginBottom: 8
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            gap: 12
                                        }}
                                    >
                                        <div>
                                            <div>
                                                <span>{loc}</span>
                                            </div>

                                            <div
                                                style={{ fontSize: 12, color: "#666" }}
                                            >
                                                {recorder && `Recorder: ${recorder}`}
                                                {country && ` — ${country}`}
                                                {date && ` — ${date}`}
                                            </div>
                                        </div>

                                        <div>
                                            <a
                                                href={pageUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-sm"
                                            >
                                                Open on Xeno-canto
                                            </a>
                                        </div>
                                    </div>

                                    {src ? (
                                        <audio
                                            ref={shouldAutoPlay ? setActiveAudioRef : undefined}
                                            controls
                                            preload={shouldAutoPlay ? "auto" : "none"}
                                            src={src}
                                            autoPlay={shouldAutoPlay}
                                            onPlay={() => onPlaybackStateChange?.(name, true)}
                                            onPause={() => onPlaybackStateChange?.(name, false)}
                                            onEnded={() => onPlaybackStateChange?.(name, false)}
                                            onCanPlay={(event) => {
                                                if (!shouldAutoPlay) return;
                                                void event.currentTarget.play().catch(() => {
                                                    setAutoplayMessage(
                                                        "Automatic playback could not start. Press Play to try again."
                                                    );
                                                });
                                            }}
                                            style={{
                                                width: "100%",
                                                marginTop: 8
                                            }}
                                        />
                                    ) : (
                                        <div
                                            style={{
                                                marginTop: 8,
                                                color: "#888"
                                            }}
                                        >
                                            No direct audio URL available
                                        </div>
                                    )}
                                    {shouldAutoPlay && autoplayMessage && (
                                        <p className="mt-2 text-sm text-amber-700 dark:text-amber-300" role="status">
                                            {autoplayMessage}
                                        </p>
                                    )}
                                </div>
                            );
                        })
                    ) : (
                        !loading && (
                            <div style={{ color: "#666" }}>
                                No recordings found
                            </div>
                        )
                    )}
                </section>
            ))}
        </>
    );
};

export default Recordings;