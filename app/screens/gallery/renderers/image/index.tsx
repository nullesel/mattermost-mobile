// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useMemo} from 'react';
import {useWindowDimensions} from 'react-native';
import {useSharedValue} from 'react-native-reanimated';

import {buildFileUrl} from '@actions/remote/file';
import {useServerUrl} from '@context/server';
import {isGif as isGifImage} from '@utils/file';
import {galleryItemToFileInfo} from '@utils/gallery';
import * as vec from '@utils/gallery/vectors';
import {calculateDimensions} from '@utils/images';

import {TransfrormerProvider, type TransformerSharedValues} from './context';
import ImageTransformer from './transformer';

import type {GalleryPagerItem} from '@typings/screens/gallery';

function ImageRenderer({
    height,
    isPageActive,
    isPagerInProgress,
    item,
    onPageStateChange,
    width,
    pagerPanGesture,
    pagerTapGesture,
    lightboxPanGesture,
}: GalleryPagerItem) {
    const windowDimensions = useWindowDimensions();
    const serverUrl = useServerUrl();
    const targetDimensions = useMemo(() => ({height, width}), [height, width]);
    const interactionsEnabled = useSharedValue(false);
    const scale = useSharedValue(1);
    const scaleOffset = useSharedValue(1);
    const translation = vec.useSharedVector(0, 0);
    const panVelocity = vec.useSharedVector(0, 0);
    const scaleTranslation = vec.useSharedVector(0, 0);
    const offset = vec.useSharedVector(0, 0);
    const canvas = vec.create(windowDimensions.width, windowDimensions.height);
    const {width: targetWidth, height: targetHeight} = useMemo(() => calculateDimensions(
        item.height,
        item.width,
        targetDimensions.width,
        targetDimensions.height,
        true,
    ), [item.width, item.height, targetDimensions.width, targetDimensions.height]);
    const image = vec.create(targetWidth, targetHeight);

    const sharedValues: TransformerSharedValues = useMemo(() => ({
        interactionsEnabled,
        isPagerInProgress,
        scale,
        scaleOffset,
        translation,
        panVelocity,
        offset,
        scaleTranslation,
        canvas,
        image,
        targetDimensions,
        targetHeight,
    }), [
        interactionsEnabled,
        isPagerInProgress,
        scale,
        scaleOffset,
        translation,
        panVelocity,
        offset,
        scaleTranslation,
        canvas,
        image,
        targetDimensions,
        targetHeight,
    ]);

    const fileInfo = useMemo(() => galleryItemToFileInfo(item), [item]);
    const autoplay = useMemo(() => {
        const ext = item.extension?.toLowerCase();
        const mime = item.mime_type?.toLowerCase();
        return (
            isGifImage(fileInfo) ||
            ext === 'gif' ||
            ext === 'webp' ||
            mime === 'image/webp' ||
            /\.(gif|webp)(\?|$)/i.test(item.uri || '')
        );
    }, [fileInfo, item.extension, item.mime_type, item.uri]);

    const source = useMemo(() => {
        if (
            autoplay &&
            item.id &&
            !item.id.startsWith('uid') &&
            item.uri?.includes('/api/v4/files/') &&
            !item.uri.startsWith('file://')
        ) {
            return buildFileUrl(serverUrl, item.id, 0);
        }

        return item.uri;
    }, [autoplay, item.id, item.uri, serverUrl]);

    return (
        <TransfrormerProvider sharedValues={sharedValues}>
            <ImageTransformer
                autoplay={autoplay}
                cacheKey={item.cacheKey}
                isPageActive={isPageActive}
                targetDimensions={targetDimensions}
                height={targetHeight}
                isSvg={item.extension === 'svg'}
                onPageStateChange={onPageStateChange}
                source={source}
                width={targetWidth}
                pagerPanGesture={pagerPanGesture}
                pagerTapGesture={pagerTapGesture}
                lightboxPanGesture={lightboxPanGesture}
            />
        </TransfrormerProvider>
    );
}

export default ImageRenderer;
