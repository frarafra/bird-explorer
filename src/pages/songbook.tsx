"use client";

import React, { useContext } from 'react';
import MainLayout from '../layouts/MainLayout';
import { BirdContext } from '../contexts/BirdContext';
import RecordingList from '../components/RecordingList';

const SongbookPage: React.FC = () => {
    const { birds, mapCenter, taxonomies, taxonomiesReady } = useContext(BirdContext);

    return (
        <MainLayout>
            <div style={{ maxWidth: 1000, margin: '0 auto' }}>
                <RecordingList
                    birds={birds}
                    mapCenter={mapCenter}
                    taxonomies={taxonomies}
                    taxonomiesReady={taxonomiesReady}
                />
            </div>
        </MainLayout>
    );
};

export default SongbookPage;
