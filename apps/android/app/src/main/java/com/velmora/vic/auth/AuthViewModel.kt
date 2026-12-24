package com.velmora.vic.auth

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.velmora.vic.device.DeviceManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val isLoading: Boolean = false,
    val isAuthenticated: Boolean = false,
    val isAuthChecked: Boolean = false,
    val authConfigured: Boolean = true,
    val trustedDevice: Boolean = false,
    val error: String? = null,
    val lockedUntil: Long? = null,
    val rotatedRecoveryKey: String? = null,
)

class AuthViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = AuthRepository(application)
    private val deviceManager = DeviceManager(application)

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    init {
        checkAuthStatus()
    }

    fun checkAuthStatus() {
        viewModelScope.launch {
            val hasLocalSession = repository.isUserLoggedIn()
            val statusResult = repository.fetchOwnerAuthStatus()
            val status = statusResult.getOrNull()

            if (statusResult.isFailure) {
                val errMsg = statusResult.exceptionOrNull()?.message
                    ?: "Unable to reach Victor authentication service."
                _uiState.update {
                    it.copy(
                        isAuthenticated = false,
                        isAuthChecked = true,
                        authConfigured = true,
                        trustedDevice = false,
                        error = errMsg,
                    )
                }
                return@launch
            }

            var verifiedAuthenticated = false
            var sessionExpiredMessage: String? = null

            if (hasLocalSession && status != null) {
                if (status.authenticated) {
                    verifiedAuthenticated = true
                } else {
                    // Attempt token refresh and re-verify against backend
                    val refreshed = repository.tryRefreshSession()
                    val rechecked = if (refreshed) repository.fetchOwnerAuthStatus().getOrNull() else null
                    if (rechecked?.authenticated == true) {
                        verifiedAuthenticated = true
                    } else {
                        repository.clearLocalSession()
                        sessionExpiredMessage = "Your session expired. Sign in to continue."
                    }
                }
            }

            _uiState.update {
                it.copy(
                    isAuthenticated = verifiedAuthenticated,
                    isAuthChecked = true,
                    authConfigured = status?.configured ?: true,
                    trustedDevice = status?.trustedDevice ?: false,
                    lockedUntil = status?.pinLockedUntil ?: status?.passwordLockedUntil,
                    error = sessionExpiredMessage,
                )
            }
            if (verifiedAuthenticated) {
                deviceManager.onAppStart()
            }
        }
    }

    fun onWebViewSessionExpired() {
        viewModelScope.launch {
            repository.clearLocalSession()
            val status = repository.fetchOwnerAuthStatus().getOrNull()
            _uiState.update {
                AuthUiState(
                    isAuthenticated = false,
                    isAuthChecked = true,
                    authConfigured = status?.configured ?: true,
                    trustedDevice = status?.trustedDevice ?: false,
                    error = "Web session expired. Please sign in again.",
                )
            }
        }
    }

    fun clearRotatedRecoveryKey() {
        _uiState.update { it.copy(rotatedRecoveryKey = null) }
    }

    fun signInWithMasterPassword(password: String) {
        if (password.isBlank()) {
            _uiState.update { it.copy(error = "Enter your Master Password.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val result = repository.signInWithMasterPassword(password)
            handleLoginResult(result)
        }
    }

    fun signInWithPin(pin: String) {
        if (pin.length != 6) {
            _uiState.update { it.copy(error = "Enter your 6-digit PIN.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val result = repository.signInWithPin(pin)
            handleLoginResult(result)
        }
    }

    fun recoverWithKey(recoveryKey: String, newPassword: String, newPin: String) {
        if (recoveryKey.isBlank() || newPassword.length < 10 || newPin.length != 6) {
            _uiState.update {
                it.copy(error = "Provide a valid recovery key, password (min 10 chars), and 6-digit PIN.")
            }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val result = repository.recoverWithKey(recoveryKey.trim(), newPassword, newPin)
            handleLoginResult(result)
        }
    }

    fun setupOwnerAccess(password: String, confirmPassword: String, pin: String, confirmPin: String, bootstrapToken: String) {
        if (bootstrapToken.isBlank()) {
            _uiState.update { it.copy(error = "Enter the owner bootstrap authorization code.") }
            return
        }
        if (password.length < 10) {
            _uiState.update { it.copy(error = "Master Password must be at least 10 characters.") }
            return
        }
        if (password != confirmPassword) {
            _uiState.update { it.copy(error = "Passwords do not match.") }
            return
        }
        if (pin.length != 6 || !pin.all { it.isDigit() }) {
            _uiState.update { it.copy(error = "PIN must be exactly 6 digits.") }
            return
        }
        if (pin != confirmPin) {
            _uiState.update { it.copy(error = "PINs do not match.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val result = repository.setupOwnerAccess(password, pin, bootstrapToken)
            handleLoginResult(result.map { it.copy() }.also { res ->
                if (res.isSuccess) {
                    _uiState.update { it.copy(authConfigured = true) }
                }
            })
        }
    }

    private suspend fun handleLoginResult(result: Result<OwnerLoginSuccess>) {
        result.fold(
            onSuccess = { success ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        isAuthenticated = true,
                        trustedDevice = true,
                        error = null,
                        lockedUntil = null,
                        rotatedRecoveryKey = success.rotatedRecoveryKey,
                    )
                }
                deviceManager.onFirstLogin(success.userId)
                deviceManager.onAppStart()
            },
            onFailure = { err ->
                val authErr = err as? OwnerAuthException
                val msg = when {
                    authErr?.remainingAttempts != null ->
                        "${authErr.message} ${authErr.remainingAttempts} attempt(s) remaining."
                    else -> err.message ?: "Authentication failed."
                }
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        error = msg,
                        lockedUntil = authErr?.lockedUntil ?: it.lockedUntil,
                    )
                }
            }
        )
    }

    fun signOut() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true) }
            deviceManager.onAppBackground()
            repository.signOut()
            val status = repository.fetchOwnerAuthStatus().getOrNull()
            _uiState.update {
                AuthUiState(
                    isAuthenticated = false,
                    isAuthChecked = true,
                    authConfigured = status?.configured ?: true,
                    trustedDevice = status?.trustedDevice ?: false,
                )
            }
        }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
}
