// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {useState} from 'react';
import {DeviceEventEmitter} from 'react-native';

import {Events} from '@constants';

import useDidMount from './did_mount';

export const useChannelSwitch = () => {
    const [loading, setLoading] = useState(false);
    useDidMount(() => {
        const l = DeviceEventEmitter.addListener(Events.CHANNEL_SWITCH, (switching: boolean) => {
            setLoading(switching);
        });
        return () => {
            l.remove();
        };
    });

    return loading;
};
