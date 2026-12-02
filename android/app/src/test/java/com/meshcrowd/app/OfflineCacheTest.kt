package com.meshcrowd.app

import org.junit.Assert.assertEquals
import org.junit.Test

class OfflineCacheTest {
    @Test fun networkAndServerUpUsesNormalLoading() = assertEquals(false, OfflineCache.preferCache(hasNetwork = true, serverFailed = false))
    @Test fun noNetworkPrefersCache() = assertEquals(true, OfflineCache.preferCache(hasNetwork = false, serverFailed = false))
    @Test fun failedServerPrefersCacheEvenWithNetwork() = assertEquals(true, OfflineCache.preferCache(hasNetwork = true, serverFailed = true))
}
