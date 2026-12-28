// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useCallback, useEffect, useState} from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    NativeModules,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import {Gesture, GestureDetector, GestureHandlerRootView} from 'react-native-gesture-handler';
import Animated, {useAnimatedStyle, useSharedValue, withTiming} from 'react-native-reanimated';
import {SafeAreaView} from 'react-native-safe-area-context';

import CompassIcon from '@components/compass_icon';

const {ImageCropModule} = NativeModules;

const CROP_SIZE = 280;
const OUTPUT_SIZE = 512;
const MIN_SCALE = 1;
const MAX_SCALE = 5;

type Props = {
    visible: boolean;
    file?: FileInfo;
    onCancel: () => void;
    onConfirm: (croppedPath: string) => void;
};

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#000000',
    },
    container: {
        flex: 1,
        justifyContent: 'space-between',
        backgroundColor: '#000000',
    },
    header: {
        paddingTop: 16,
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    title: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '600',
    },
    subtitle: {
        color: 'rgba(255,255,255,0.65)',
        fontSize: 13,
        marginTop: 4,
    },
    stage: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cropCircle: {
        width: CROP_SIZE,
        height: CROP_SIZE,
        borderRadius: CROP_SIZE / 2,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.85)',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#111111',
    },
    zoomControls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        marginBottom: 20,
    },
    zoomButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    resetButton: {
        paddingHorizontal: 16,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    resetText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '500',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingBottom: 24,
        gap: 16,
    },
    button: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelButton: {
        backgroundColor: 'rgba(255,255,255,0.14)',
    },
    confirmButton: {
        backgroundColor: '#4A7CE8',
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
});

const clampValue = (value: number, minVal: number, maxVal: number) => {
    'worklet';
    return Math.min(Math.max(value, minVal), maxVal);
};

const ProfileImageCropModal = ({visible, file, onCancel, onConfirm}: Props) => {
    const [naturalSize, setNaturalSize] = useState<{width: number; height: number} | null>(null);
    const [cropping, setCropping] = useState(false);

    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const savedTranslateX = useSharedValue(0);
    const savedTranslateY = useSharedValue(0);
    const baseW = useSharedValue(CROP_SIZE);
    const baseH = useSharedValue(CROP_SIZE);

    const rawUri = file?.localPath || file?.uri || '';
    const sourceUri = rawUri && Platform.OS === 'android' && !rawUri.startsWith('content://') && !rawUri.startsWith('file://') && !rawUri.startsWith('http')
        ? `file://${rawUri}`
        : rawUri;

    useEffect(() => {
        if (!visible || !sourceUri) {
            return;
        }

        scale.value = 1;
        savedScale.value = 1;
        translateX.value = 0;
        translateY.value = 0;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;

        Image.getSize(
            sourceUri,
            (width, height) => {
                if (width > 0 && height > 0) {
                    const cover = Math.max(CROP_SIZE / width, CROP_SIZE / height);
                    baseW.value = width * cover;
                    baseH.value = height * cover;
                    setNaturalSize({width, height});
                }
            },
            () => {
                if (file?.width && file?.height) {
                    const cover = Math.max(CROP_SIZE / file.width, CROP_SIZE / file.height);
                    baseW.value = file.width * cover;
                    baseH.value = file.height * cover;
                    setNaturalSize({width: file.width, height: file.height});
                } else {
                    baseW.value = CROP_SIZE;
                    baseH.value = CROP_SIZE;
                    setNaturalSize({width: CROP_SIZE, height: CROP_SIZE});
                }
            },
        );
    }, [visible, sourceUri, file?.width, file?.height, baseH, baseW, savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY]);

    const panGesture = Gesture.Pan()
        .onStart(() => {
            savedTranslateX.value = translateX.value;
            savedTranslateY.value = translateY.value;
        })
        .onUpdate((e) => {
            const dispW = baseW.value * scale.value;
            const dispH = baseH.value * scale.value;
            const maxTx = Math.max(0, (dispW - CROP_SIZE) / 2);
            const maxTy = Math.max(0, (dispH - CROP_SIZE) / 2);
            translateX.value = clampValue(savedTranslateX.value + e.translationX, -maxTx, maxTx);
            translateY.value = clampValue(savedTranslateY.value + e.translationY, -maxTy, maxTy);
        });

    const pinchGesture = Gesture.Pinch()
        .onStart(() => {
            savedScale.value = scale.value;
        })
        .onUpdate((e) => {
            const nextScale = clampValue(savedScale.value * e.scale, MIN_SCALE, MAX_SCALE);
            scale.value = nextScale;
            const dispW = baseW.value * nextScale;
            const dispH = baseH.value * nextScale;
            const maxTx = Math.max(0, (dispW - CROP_SIZE) / 2);
            const maxTy = Math.max(0, (dispH - CROP_SIZE) / 2);
            translateX.value = clampValue(translateX.value, -maxTx, maxTx);
            translateY.value = clampValue(translateY.value, -maxTy, maxTy);
        });

    const composedGesture = Gesture.Simultaneous(panGesture, pinchGesture);

    const imageAnimatedStyle = useAnimatedStyle(() => ({
        width: baseW.value,
        height: baseH.value,
        transform: [
            {translateX: translateX.value},
            {translateY: translateY.value},
            {scale: scale.value},
        ],
    }));

    const applyZoom = useCallback((delta: number) => {
        const nextScale = Math.min(Math.max(scale.value + delta, MIN_SCALE), MAX_SCALE);
        const dispW = baseW.value * nextScale;
        const dispH = baseH.value * nextScale;
        const maxTx = Math.max(0, (dispW - CROP_SIZE) / 2);
        const maxTy = Math.max(0, (dispH - CROP_SIZE) / 2);
        scale.value = withTiming(nextScale, {duration: 150});
        translateX.value = withTiming(Math.min(Math.max(translateX.value, -maxTx), maxTx), {duration: 150});
        translateY.value = withTiming(Math.min(Math.max(translateY.value, -maxTy), maxTy), {duration: 150});
    }, [baseH, baseW, scale, translateX, translateY]);

    const resetTransform = useCallback(() => {
        scale.value = withTiming(1, {duration: 180});
        translateX.value = withTiming(0, {duration: 180});
        translateY.value = withTiming(0, {duration: 180});
    }, [scale, translateX, translateY]);

    const handleConfirm = useCallback(async () => {
        if (!sourceUri || !naturalSize || !ImageCropModule?.cropSquare) {
            onConfirm(rawUri);
            return;
        }

        setCropping(true);
        try {
            const currentScale = scale.value;
            const dispW = baseW.value * currentScale;
            const dispH = baseH.value * currentScale;
            const imgLeft = ((CROP_SIZE - dispW) / 2) + translateX.value;
            const imgTop = ((CROP_SIZE - dispH) / 2) + translateY.value;

            const cropX = Math.min(Math.max(-imgLeft / dispW, 0), 1);
            const cropY = Math.min(Math.max(-imgTop / dispH, 0), 1);
            const cropWidth = Math.min(Math.max(CROP_SIZE / dispW, 0.01), 1 - cropX);
            const cropHeight = Math.min(Math.max(CROP_SIZE / dispH, 0.01), 1 - cropY);

            const result = await ImageCropModule.cropSquare(
                sourceUri,
                cropX,
                cropY,
                cropWidth,
                cropHeight,
                OUTPUT_SIZE,
            );
            onConfirm(result.uri);
        } catch {
            Alert.alert('Fehler', 'Foto konnte nicht zugeschnitten werden.');
        } finally {
            setCropping(false);
        }
    }, [baseH, baseW, naturalSize, onConfirm, rawUri, scale, sourceUri, translateX, translateY]);

    return (
        <Modal
            visible={visible}
            animationType='slide'
            onRequestClose={onCancel}
            statusBarTranslucent={true}
        >
            <GestureHandlerRootView style={styles.root}>
                <SafeAreaView style={styles.container}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Profilfoto ausrichten</Text>
                        <Text style={styles.subtitle}>Verschieben und zum Zoomen auseinanderziehen</Text>
                    </View>

                    <View style={styles.stage}>
                        <GestureDetector gesture={composedGesture}>
                            <View style={styles.cropCircle}>
                                {Boolean(sourceUri && naturalSize) ? (
                                    <Animated.Image
                                        source={{uri: sourceUri}}
                                        style={imageAnimatedStyle}
                                        resizeMode='cover'
                                    />
                                ) : (
                                    <ActivityIndicator color='#FFFFFF'/>
                                )}
                            </View>
                        </GestureDetector>
                    </View>

                    <View>
                        <View style={styles.zoomControls}>
                            <Pressable
                                style={styles.zoomButton}
                                onPress={() => applyZoom(-0.4)}
                            >
                                <CompassIcon
                                    name='minus'
                                    size={22}
                                    color='#FFFFFF'
                                />
                            </Pressable>
                            <Pressable
                                style={styles.resetButton}
                                onPress={resetTransform}
                            >
                                <Text style={styles.resetText}>Zurücksetzen</Text>
                            </Pressable>
                            <Pressable
                                style={styles.zoomButton}
                                onPress={() => applyZoom(0.4)}
                            >
                                <CompassIcon
                                    name='plus'
                                    size={22}
                                    color='#FFFFFF'
                                />
                            </Pressable>
                        </View>

                        <View style={styles.footer}>
                            <Pressable
                                style={[styles.button, styles.cancelButton]}
                                onPress={onCancel}
                                disabled={cropping}
                            >
                                <Text style={styles.buttonText}>Abbrechen</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.button, styles.confirmButton]}
                                onPress={handleConfirm}
                                disabled={cropping || !naturalSize}
                            >
                                {cropping ? (
                                    <ActivityIndicator color='#FFFFFF'/>
                                ) : (
                                    <Text style={styles.buttonText}>Übernehmen</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </SafeAreaView>
            </GestureHandlerRootView>
        </Modal>
    );
};

export default ProfileImageCropModal;
