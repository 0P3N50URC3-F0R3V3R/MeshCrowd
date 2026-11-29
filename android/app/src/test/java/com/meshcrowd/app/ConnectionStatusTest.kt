package com.meshcrowd.app

import org.junit.Assert.assertEquals
import org.junit.Test

class ConnectionStatusTest {
    @Test fun oneFailedProbeDoesNotFlap() {
        val s = ConnectionStatus()
        s.report(reachable = true, hasNetwork = true)
        assertEquals(ConnectionStatus.State.CONNECTED, s.report(reachable = false, hasNetwork = true))
    }

    @Test fun twoFailedProbesMeanTheServerIsGone() {
        val s = ConnectionStatus()
        s.report(reachable = false, hasNetwork = true)
        assertEquals(ConnectionStatus.State.NO_SERVER, s.report(reachable = false, hasNetwork = true))
    }

    @Test fun noNetworkShowsAtOnce() {
        val s = ConnectionStatus()
        assertEquals(ConnectionStatus.State.NO_NETWORK, s.report(reachable = false, hasNetwork = false))
    }

    // A server on the LAN answers even when the phone says the network has no internet.
    @Test fun reachableServerWinsOverMissingInternet() {
        val s = ConnectionStatus()
        s.report(reachable = false, hasNetwork = false)
        assertEquals(ConnectionStatus.State.CONNECTED, s.report(reachable = true, hasNetwork = false))
    }

    @Test fun oneGoodProbeRecoversAndResetsTheCount() {
        val s = ConnectionStatus()
        repeat(2) { s.report(reachable = false, hasNetwork = true) }
        assertEquals(ConnectionStatus.State.CONNECTED, s.report(reachable = true, hasNetwork = true))
        assertEquals(ConnectionStatus.State.CONNECTED, s.report(reachable = false, hasNetwork = true))
    }

    @Test fun proxyErrorsCountAsUnreachable() {
        assertEquals(true, ConnectionStatus.isServerAnswer(200))
        assertEquals(true, ConnectionStatus.isServerAnswer(404))
        assertEquals(false, ConnectionStatus.isServerAnswer(502))
        assertEquals(false, ConnectionStatus.isServerAnswer(-1))
    }
}
