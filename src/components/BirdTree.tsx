import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface BirdTreeProps {
    observedBirds: Record<string, string>;
    taxonomies: Record<string, string>;
    taxonomiesReady: boolean;
    playingSpecies: string | null;
    onSelectBird: (name: string, shouldPlay: boolean) => Promise<boolean>;
}

const TREE_TAXONOMY_GROUPS = [
    'Accentors',
    'African Warblers',
    'Akalats',
    'Antbirds',
    'Antpittas',
    'Australasian Robins',
    'Babblers',
    'Berrypeckers',
    'Bowerbirds',
    'Bulbuls',
    'Bush Warblers',
    'Canaries and Seedeaters',
    'Cardinals and Allies',
    'Cisticolas and Allies',
    'Cotingas',
    'Crows, Jays and Magpies',
    'Dippers',
    'Drongos',
    'Fairywrens',
    'Fantails',
    'Finches',
    'Flowerpeckers',
    'Flycatchers',
    'Grassbirds',
    'Grasswrens',
    'Grackles and New World Blackbirds',
    'Gnatcatchers',
    'Honeyeaters',
    'Hornbills',
    'Hypocolius',
    'Jays and Magpies',
    'Kinglets',
    'Larks',
    'Laughingthrushes',
    'Leaf Warblers',
    'Manakins',
    'Martins',
    'Mockingbirds and Thrashers',
    'Monarch Flycatchers',
    'Munias and Mannikins',
    'New World Sparrows',
    'New World Warblers',
    'Nuthatches',
    'Orioles',
    'Ovenbirds and Woodcreepers',
    'Oxpeckers',
    'Pipits and Wagtails',
    'Robins and Chats',
    'Rockfowl',
    'Scrub Jays',
    'Shrikes',
    'Silky-flycatchers',
    'Sitellas',
    'Sparrows',
    'Starlings',
    'Sunbirds',
    'Swallows',
    'Tanagers',
    'Tapaculos',
    'Tits and Chickadees',
    'Treecreepers',
    'Treepies',
    'Thrushes',
    'Tits',
    'Vangas',
    'Vireos',
    'Waxbills',
    'Waxwings',
    'Weavers',
    'Whistlers',
    'White-eyes',
    'Whiteheads',
    'Wrens',
    'Wrentits',
].map((group) => group.toLowerCase());

const BIRD_COLOR_CLASSES = [
    'bg-[#e56852]',
    'bg-[#4d8ec4]',
    'bg-[#e6a83f]',
    'bg-[#7b67b1]',
    'bg-[#db7189]',
];

const getLastWord = (value: string) =>
    value.trim().split(/\s+/).filter(Boolean).slice(-1)[0]?.toLowerCase() || '';

const getFirstWord = (value: string) =>
    value.trim().split(/\s+/).filter(Boolean)[0] || '';

const compareBirdsByLastWord = (first: string, second: string) =>
    getLastWord(first).localeCompare(getLastWord(second)) ||
    getFirstWord(first).localeCompare(getFirstWord(second)) ||
    first.localeCompare(second);

const shuffleBirds = (names: string[], avoidFirst?: string) => {
    const shuffled = [...names];

    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[randomIndex]] = [
            shuffled[randomIndex],
            shuffled[index],
        ];
    }

    if (shuffled.length > 1 && shuffled[0] === avoidFirst) {
        const swapIndex = 1 + Math.floor(Math.random() * (shuffled.length - 1));
        [shuffled[0], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[0]];
    }

    return shuffled;
};

const TreeBird: React.FC<{
    x: number;
    y: number;
    color: string;
    name: string;
    isSinging: boolean;
    scale?: number;
}> = ({ x, y, color, name, isSinging, scale = 1 }) => (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <title>{name}</title>
        <ellipse cx="0" cy="0" rx="10" ry="7" fill={color} />
        <circle cx="7" cy="-5" r="5" fill={color} />
        {isSinging ? (
            <path
                d="M20 -5l-7 2 7 2"
                fill="none"
                stroke="#e69b45"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        ) : (
            <path d="M12 -5l7 2-7 2z" fill="#e69b45" />
        )}
        <path d="M-9 -1l-9 -5 3 10z" fill={color} />
        <ellipse cx="1" cy="-2" rx="5" ry="3" fill="white" opacity=".28" />
        <circle cx="8" cy="-6" r="1" fill="#263238" />
        <path d="M-2 6v4m5-4v4" stroke="#75543c" strokeWidth="1.5" />
    </g>
);

const BirdTree: React.FC<BirdTreeProps> = ({
    observedBirds,
    taxonomies,
    taxonomiesReady,
    playingSpecies,
    onSelectBird,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [selectedBirdNames, setSelectedBirdNames] = useState<string[]>([]);
    const [lastSelectedBirdName, setLastSelectedBirdName] = useState<string | null>(null);
    const [selectionMessage, setSelectionMessage] = useState<string | null>(null);
    const [isAutoplaying, setIsAutoplaying] = useState(false);
    const [autoplayOrder, setAutoplayOrder] = useState<string[]>([]);
    const [autoplayIndex, setAutoplayIndex] = useState(0);
    const isOpenRef = useRef(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const selectionRequestRef = useRef(0);
    const autoplayAttemptRef = useRef(0);
    const autoplaySkippedRef = useRef(0);
    const advanceAutoplayRef = useRef<() => void>(() => {});
    const onSelectBirdRef = useRef(onSelectBird);
    const playingSpeciesRef = useRef(playingSpecies);
    onSelectBirdRef.current = onSelectBird;
    playingSpeciesRef.current = playingSpecies;
    const hasObservedBirds = Object.keys(observedBirds).length > 0;
    const eligibleBirdsByGroup = useMemo(() => {
        const groups = new Map<string, string[]>();
        if (!taxonomiesReady) return groups;

        for (const [name, speciesCode] of Object.entries(observedBirds)) {
            const taxonomyGroup = (taxonomies[speciesCode] ?? '').trim();
            if (
                !TREE_TAXONOMY_GROUPS.some((group) =>
                    taxonomyGroup.toLowerCase().includes(group)
                )
            ) {
                continue;
            }

            const groupBirds = groups.get(taxonomyGroup) ?? [];
            groupBirds.push(name);
            groups.set(taxonomyGroup, groupBirds);
        }

        return groups;
    }, [observedBirds, taxonomies, taxonomiesReady]);
    const treeBirdNames = useMemo(
        () =>
            Array.from(eligibleBirdsByGroup.values())
                .flat()
                .sort(compareBirdsByLastWord),
        [eligibleBirdsByGroup]
    );
    const visibleSelectedBirds = treeBirdNames.filter((name) =>
        selectedBirdNames.includes(name)
    );
    const singingBirdName =
        isAutoplaying && playingSpecies && treeBirdNames.includes(playingSpecies)
            ? playingSpecies
            : null;
    const displayedBirdNames = singingBirdName
        ? [singingBirdName, ...treeBirdNames.filter((name) => name !== singingBirdName)]
        : treeBirdNames;

    const clearAutoplay = useCallback(() => {
        autoplayAttemptRef.current += 1;
        autoplaySkippedRef.current = 0;
        advanceAutoplayRef.current = () => {};
        setIsAutoplaying(false);
        setAutoplayOrder([]);
        setAutoplayIndex(0);
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                closeRef.current?.click();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        closeRef.current?.focus();
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpenRef.current || !isAutoplaying || autoplayOrder.length === 0) return;

        const birdName = autoplayOrder[autoplayIndex];
        if (!birdName) return;

        let cancelled = false;
        let advanced = false;
        let fallbackTimeout: number | undefined;
        const attempt = ++autoplayAttemptRef.current;

        const advance = () => {
            if (cancelled || advanced || !isOpenRef.current) return;
            advanced = true;

            if (autoplayIndex + 1 < autoplayOrder.length) {
                setAutoplayIndex(autoplayIndex + 1);
                return;
            }

            setAutoplayOrder(shuffleBirds(treeBirdNames, birdName));
            setAutoplayIndex(0);
            autoplaySkippedRef.current = 0;
        };
        advanceAutoplayRef.current = advance;

        setSelectedBirdNames((names) =>
            names.includes(birdName) ? names : [...names, birdName]
        );
        setLastSelectedBirdName(birdName);
        setSelectionMessage(null);

        void onSelectBirdRef.current(birdName, true).then((hasRecording) => {
            if (
                cancelled ||
                !isOpenRef.current ||
                attempt !== autoplayAttemptRef.current
            ) {
                return;
            }

            if (!hasRecording) {
                autoplaySkippedRef.current += 1;
                if (autoplaySkippedRef.current >= autoplayOrder.length) {
                    setSelectionMessage('No songbook recordings are available for these birds.');
                    clearAutoplay();
                    void onSelectBirdRef.current(birdName, false);
                    return;
                }

                advance();
                return;
            }

            autoplaySkippedRef.current = 0;
            fallbackTimeout = window.setTimeout(() => {
                if (playingSpeciesRef.current !== birdName) advance();
            }, 12000);
        }).catch((error: unknown) => {
            if (
                cancelled ||
                !isOpenRef.current ||
                attempt !== autoplayAttemptRef.current
            ) {
                return;
            }

            setSelectionMessage(
                error instanceof Error ? error.message : 'Unable to load a songbook recording.'
            );
            clearAutoplay();
            void onSelectBirdRef.current(birdName, false);
        });

        return () => {
            cancelled = true;
            if (fallbackTimeout !== undefined) {
                window.clearTimeout(fallbackTimeout);
            }
            if (advanceAutoplayRef.current === advance) {
                advanceAutoplayRef.current = () => {};
            }
        };
    }, [autoplayIndex, autoplayOrder, clearAutoplay, isAutoplaying, treeBirdNames]);

    useEffect(() => {
        if (
            !isAutoplaying ||
            !autoplayOrder.length ||
            playingSpecies !== autoplayOrder[autoplayIndex]
        ) {
            return;
        }

        const timeout = window.setTimeout(() => {
            advanceAutoplayRef.current();
        }, 10000);

        return () => window.clearTimeout(timeout);
    }, [autoplayIndex, autoplayOrder, isAutoplaying, playingSpecies, treeBirdNames]);

    const startAutoplay = () => {
        if (treeBirdNames.length === 0) return;

        selectionRequestRef.current += 1;
        autoplayAttemptRef.current += 1;
        autoplaySkippedRef.current = 0;
        setSelectedBirdNames([]);
        setLastSelectedBirdName(null);
        setSelectionMessage(null);
        setAutoplayOrder(shuffleBirds(treeBirdNames));
        setAutoplayIndex(0);
        setIsAutoplaying(true);
    };

    const stopAutoplay = () => {
        const birdToStop = playingSpecies ?? autoplayOrder[autoplayIndex];
        clearAutoplay();
        if (birdToStop) {
            void onSelectBirdRef.current(birdToStop, false);
        }
    };

    const close = () => {
        const birdToStop =
            playingSpeciesRef.current ??
            autoplayOrder[autoplayIndex] ??
            selectedBirdNames[selectedBirdNames.length - 1];
        isOpenRef.current = false;
        selectionRequestRef.current += 1;
        clearAutoplay();
        setIsOpen(false);
        setSelectedBirdNames([]);
        setLastSelectedBirdName(null);
        setSelectionMessage(null);
        if (birdToStop) {
            void onSelectBirdRef.current(birdToStop, false);
        }
        triggerRef.current?.focus();
    };

    const handleSelectBird = async (name: string) => {
        const request = ++selectionRequestRef.current;
        if (isAutoplaying) clearAutoplay();
        setSelectedBirdNames((names) =>
            names.includes(name) ? names : [...names, name]
        );
        setLastSelectedBirdName(name);
        setSelectionMessage(null);

        if (playingSpecies === name) {
            await onSelectBird(name, false);
            return;
        }

        try {
            const hasRecording = await onSelectBird(name, true);
            if (request === selectionRequestRef.current && !hasRecording) {
                setSelectionMessage(`No songbook recording found for ${name}.`);
            }
        } catch (error) {
            if (request === selectionRequestRef.current) {
                setSelectionMessage(
                    error instanceof Error ? error.message : 'Unable to load this recording.'
                );
            }
        }
    };

    const birdColors = ['#e56852', '#4d8ec4', '#e6a83f', '#7b67b1', '#db7189'];
    const birdScale = Math.min(1, Math.sqrt(18 / Math.max(visibleSelectedBirds.length, 1)));

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => {
                    isOpenRef.current = true;
                    setIsOpen(true);
                }}
                aria-label="Open the bird tree"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-emerald-800 shadow-sm transition hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:border-emerald-500 dark:hover:bg-slate-700"
            >
                <span className="text-xl leading-none" aria-hidden="true">🌳</span>
            </button>

            {isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) close();
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="bird-tree-title"
                        onKeyDown={(event) => {
                            if (event.key === 'Tab') {
                                event.preventDefault();
                                closeRef.current?.focus();
                            }
                        }}
                        className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                    >
                        <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-7 sm:pt-6">
                            <div className="flex items-center gap-2">
                                <h2
                                    id="bird-tree-title"
                                    className="text-xl font-semibold text-slate-900 dark:text-white"
                                >
                                    A little bird tree
                                </h2>
                                {treeBirdNames.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={isAutoplaying ? stopAutoplay : startAutoplay}
                                        aria-label={isAutoplaying ? 'Stop autoplay' : 'Play random birds'}
                                        aria-pressed={isAutoplaying}
                                        title={isAutoplaying ? 'Stop autoplay' : 'Play random birds'}
                                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                            isAutoplaying
                                                ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950'
                                                : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950'
                                        }`}
                                    >
                                        {isAutoplaying ? (
                                            <svg
                                                aria-hidden="true"
                                                viewBox="0 0 24 24"
                                                className="h-5 w-5 fill-current"
                                            >
                                                <rect x="6" y="6" width="12" height="12" rx="1.5" />
                                            </svg>
                                        ) : (
                                            <svg
                                                aria-hidden="true"
                                                viewBox="0 0 24 24"
                                                className="h-5 w-5 fill-current"
                                            >
                                                <path d="M8 5.5v13l11-6.5z" />
                                            </svg>
                                        )}
                                    </button>
                                )}
                            </div>
                            <button
                                ref={closeRef}
                                type="button"
                                onClick={close}
                                aria-label="Close the bird tree"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                                ×
                            </button>
                        </div>

                        <div className="px-3 pb-4 sm:px-6 sm:pb-6">
                            <svg
                                viewBox="0 0 480 300"
                                role="img"
                                aria-label={`Leafy tree with ${visibleSelectedBirds.length} selected birds`}
                                className="h-auto w-full rounded-xl"
                            >
                                <defs>
                                    <linearGradient id="bird-tree-sky" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0" stopColor="#dff3fa" />
                                        <stop offset="1" stopColor="#f5f8e9" />
                                    </linearGradient>
                                </defs>
                                <rect width="480" height="300" rx="16" fill="url(#bird-tree-sky)" />
                                <circle cx="395" cy="58" r="25" fill="#f8d77a" opacity=".85" />
                                <path d="M0 248c70-20 112 8 179-4 79-14 145 8 301-9v65H0z" fill="#b9dba8" />
                                <path d="M236 265c5-58-2-104-2-158m0 107c-23-29-53-48-86-57m86 39c25-31 55-51 93-64m-92 22c-4-31-18-54-39-73m39 107c34-5 65-1 96 12" fill="none" stroke="#805638" strokeWidth="15" strokeLinecap="round" />
                                <g fill="#72a96b">
                                    <circle cx="135" cy="118" r="47" />
                                    <circle cx="177" cy="88" r="50" />
                                    <circle cx="224" cy="101" r="58" />
                                    <circle cx="275" cy="87" r="51" />
                                    <circle cx="326" cy="112" r="54" />
                                    <circle cx="161" cy="151" r="43" />
                                    <circle cx="287" cy="145" r="47" />
                                </g>
                                <g fill="#8cbd7d" opacity=".75">
                                    <circle cx="173" cy="73" r="23" />
                                    <circle cx="250" cy="76" r="24" />
                                    <circle cx="318" cy="98" r="25" />
                                    <circle cx="124" cy="119" r="20" />
                                    <circle cx="278" cy="131" r="22" />
                                </g>
                                {visibleSelectedBirds.map((name, index) => {
                                    const angle = index * Math.PI * (3 - Math.sqrt(5));
                                    const radius = visibleSelectedBirds.length === 1
                                        ? 0
                                        : Math.sqrt((index + 0.5) / visibleSelectedBirds.length);

                                    return (
                                        <TreeBird
                                            key={name}
                                            x={240 + Math.cos(angle) * radius * 105}
                                            y={125 + Math.sin(angle) * radius * 57}
                                            color={birdColors[treeBirdNames.indexOf(name) % birdColors.length]}
                                            name={name}
                                            isSinging={playingSpecies === name}
                                            scale={birdScale}
                                        />
                                    );
                                })}
                            </svg>

                            {!taxonomiesReady && hasObservedBirds && (
                                <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-300" role="status">
                                    Loading observed bird taxonomy…
                                </p>
                            )}
                            {!hasObservedBirds && (
                                <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-300">
                                    No observations are available for this area.
                                </p>
                            )}
                            {hasObservedBirds && taxonomiesReady && treeBirdNames.length === 0 && (
                                <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-300">
                                    No observed birds from these taxonomy groups.
                                </p>
                            )}
                            {treeBirdNames.length > 0 && (
                                <ul className="mt-3 flex flex-wrap justify-center gap-2">
                                    {displayedBirdNames.map((name) => (
                                        <li key={name}>
                                            <button
                                                type="button"
                                                onClick={() => void handleSelectBird(name)}
                                                aria-pressed={visibleSelectedBirds.includes(name)}
                                                aria-label={playingSpecies === name ? `Stop ${name} song` : `Play ${name} song`}
                                                className={`rounded-full px-3 py-1 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                                    visibleSelectedBirds.includes(name)
                                                        ? lastSelectedBirdName === name
                                                            ? 'bg-green-600 text-white dark:bg-green-400 dark:text-slate-950'
                                                            : 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
                                                        : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-100 dark:hover:bg-emerald-900'
                                                }`}
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={`mr-1.5 inline-block h-2 w-2 rounded-full ${BIRD_COLOR_CLASSES[treeBirdNames.indexOf(name) % BIRD_COLOR_CLASSES.length]}`}
                                                />
                                                {name}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {selectionMessage && (
                                <p className="mt-3 text-center text-sm text-amber-700 dark:text-amber-300" role="status">
                                    {selectionMessage}
                                </p>
                            )}
                        </div>
                    </section>
                </div>
            )}
        </>
    );
};

export default BirdTree;
