package com.meshcrowd.app

// What the permanent notification says. The server answering is what counts; the phone's own network only
// explains why it does not.
class ConnectionStatus {
    enum class State { CONNECTED, NO_SERVER, NO_NETWORK }

    private var failures = 0
    var state = State.CONNECTED
        private set

    // True while a failure is not yet confirmed, or lasts: probe again soon.
    val failing get() = failures > 0

    fun report(reachable: Boolean, hasNetwork: Boolean): State {
        failures = if (reachable) 0 else failures + 1
        state = when {
            reachable -> State.CONNECTED
            !hasNetwork -> State.NO_NETWORK
            failures >= 2 -> State.NO_SERVER
            else -> state
        }
        return state
    }

    companion object {
        // Any answer from the server counts, even 401 or 404; 5xx is a reverse proxy standing in for a server that is down.
        fun isServerAnswer(code: Int) = code in 100..499
    }
}
