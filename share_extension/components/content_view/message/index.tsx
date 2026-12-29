// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useCallback, useMemo, useState} from 'react';
import {useIntl} from 'react-intl';
import {StyleSheet, View} from 'react-native';

import FloatingTextInput from '@components/floating_input/floating_text_input_label';
import {getShareExtensionState, setShareExtensionMessage} from '@share/state';

type Props = {
    theme: Theme;
}

const styles = StyleSheet.create({
    container: {
        marginHorizontal: 20,
        marginTop: 20,
    },
});

const Message = ({theme}: Props) => {
    const intl = useIntl();
    const [value, setValue] = useState(() => getShareExtensionState().message ?? '');

    const label = useMemo(() => {
        return intl.formatMessage({
            id: 'share_extension.message',
            defaultMessage: 'Enter a message (optional)',
        });
    }, [intl]);

    const onChangeText = useCallback((text: string) => {
        setValue(text);
        setShareExtensionMessage(text);
    }, []);

    return (
        <View style={styles.container}>
            <FloatingTextInput
                label={label}
                multiline={true}
                onChangeText={onChangeText}
                theme={theme}
                value={value}
                multilineInputHeight={154}
            />
        </View>
    );
};

export default Message;
