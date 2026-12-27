// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {flushOrphanedAuditQueues} from '@actions/remote/ephemeral_mode';
import {CallsManager} from '@calls/calls_manager';
import DatabaseManager from '@database/manager';
import CallsNative from '@init/calls_native';
import {getAllServerCredentials} from '@init/credentials';
import {migrateLegacyPreauthSecret} from '@init/credentials_migration';
import ManagedApp from '@init/managed_app';
import PushNotifications from '@init/push_notifications';
import EphemeralModeManager from '@managers/ephemeral_mode_manager';
import GlobalEventHandler from '@managers/global_event_handler';
import NetworkManager from '@managers/network_manager';
import SecurityManager from '@managers/security_manager';
import SessionAttributesManager from '@managers/session_attributes_manager';
import SessionManager from '@managers/session_manager';
import WebsocketManager from '@managers/websocket_manager';
import {getAllServers, queryAllActiveServers} from '@queries/app/servers';
import EphemeralStore from '@store/ephemeral_store';
import {NavigationStore} from '@store/navigation_store';
import {logInfo, logWarning} from '@utils/log';

// Controls whether the main initialization (database, etc...) is done, either on app launch
// or on the Share Extension, for example.
let baseAppInitialized = false;
let serverCredentials: ServerCredential[] = [];

// Fallback Polyfill for Promise.allSettle
Promise.allSettled = Promise.allSettled || (<T>(promises: Array<Promise<T>>) => Promise.all(
    promises.map((p) => p.
        then((value) => ({
            status: 'fulfilled',
            value,
        })).
        catch((reason) => ({
            status: 'rejected',
            reason,
        })),
    ),
));

async function timedStep<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const start = Date.now();
    try {
        return await fn();
    } finally {
        const elapsed = Date.now() - start;
        if (elapsed >= 500) {
            logWarning(`[init] ${name} took ${elapsed}ms`);
        } else {
            logInfo(`[init] ${name} took ${elapsed}ms`);
        }
    }
}

export async function initialize() {
    if (!baseAppInitialized) {
        baseAppInitialized = true;
        try {
            await timedStep('DatabaseManager.initAppDatabase', () => DatabaseManager.initAppDatabase());

            // Keystore entries with no matching active DB row are skipped (accepted vs listing every service).
            const activeUrls = (await timedStep('queryAllActiveServers', async () => (await queryAllActiveServers()?.fetch() ?? []).map((s) => s.url)));

            // Ownership must consider inactive/soft-logged-out servers too — a sole active host is
            // not enough to attribute the legacy shared secret safely.
            const allServerUrls = (await timedStep('getAllServers', async () => (await getAllServers()).map((s) => s.url)));

            // Must precede getAllServerCredentials, which caches the secrets for the whole session.
            await timedStep('migrateLegacyPreauthSecret', () => migrateLegacyPreauthSecret(allServerUrls));

            serverCredentials = await timedStep('getAllServerCredentials', () => getAllServerCredentials(activeUrls));

            await timedStep('DatabaseManager.initServerDatabases', () => DatabaseManager.initServerDatabases(serverCredentials.map((c) => c.serverUrl)));
            await timedStep('NetworkManager.init', () => NetworkManager.init(serverCredentials));

            flushOrphanedAuditQueues(serverCredentials);

            // EphemeralModeManager init runs before WS init so any pending wipes
            // complete before WebSocket clients start populating server databases.
            await timedStep('EphemeralModeManager.init', () => EphemeralModeManager.init(serverCredentials));
            await timedStep('WebsocketManager.init', () => WebsocketManager.init(serverCredentials));
        } catch (error) {
            baseAppInitialized = false;
            throw error;
        }
    }

    NavigationStore.reset();
    EphemeralStore.setCurrentThreadId('');
    EphemeralStore.setProcessingNotification('');

    await timedStep('SecurityManager.init', () => SecurityManager.init());

    await timedStep('SessionAttributesManager.syncStaticValues', () => SessionAttributesManager.syncStaticValues());

    GlobalEventHandler.init();
    ManagedApp.init();
    SessionManager.init();
    CallsManager.initialize();
    CallsNative.init();

    PushNotifications.init(serverCredentials.length > 0);
}

export function cleanup() {
    ManagedApp.cleanup();
    GlobalEventHandler.cleanup();
    SecurityManager.cleanup();
    SessionManager.cleanup();
    CallsManager.cleanup();
    CallsNative.cleanup();
    PushNotifications.cleanup();
    EphemeralModeManager.cleanup();
}
