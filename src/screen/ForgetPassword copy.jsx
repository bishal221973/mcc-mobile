import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native'
import React, { useEffect, useRef, useState } from 'react'
import Ionicons from 'react-native-vector-icons/Ionicons'
import Toast from 'react-native-toast-message'
import axios from '../services/axios'

const PRIMARY = '#0C3F80'
const OTP_LENGTH = 6
const RESEND_SECONDS = 30
const MIN_PASSWORD_LENGTH = 8

// Adjust these endpoints to match your API
const ENDPOINTS = {
  sendOtp: '/customer/forgot-password/send-otp',
  verifyOtp: '/customer/forgot-password/verify-otp',
  resetPassword: '/customer/forgot-password/reset',
}

const STEPS = ['email', 'otp', 'password']

const ForgetPassword = ({ navigation }) => {
  const [step, setStep] = useState('email')

  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''))
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const [loading, setLoading] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  const otpRefs = useRef([])
  const confirmRef = useRef(null)

  // ---------------------------------------------------------------
  // Resend countdown
  // ---------------------------------------------------------------
  useEffect(() => {
    if (secondsLeft <= 0) return

    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  const otpValue = otp.join('')

  // ---------------------------------------------------------------
  // API actions
  // ---------------------------------------------------------------
  const showApiError = (title, error, fallback) => {
    console.log(error?.response?.data || error)
    Alert.alert(title, error?.response?.data?.message || fallback)
  }

  // Step 1 -> send OTP (also used for "Resend")
  const handleSendOtp = async (isResend = false) => {
    const trimmed = email.trim()

    if (!trimmed) {
      Alert.alert('Email Required', 'Please enter your email address.')
      return
    }

    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.')
      return
    }

    try {
      setLoading(true)

      const response = await axios.post(ENDPOINTS.sendOtp, { email: trimmed })

      Toast.show({
        type: 'success',
        text1: isResend ? 'OTP Resent' : 'OTP Sent',
        text2: response?.data?.message || `A ${OTP_LENGTH}-digit code was sent to your email.`,
      })

      setOtp(Array(OTP_LENGTH).fill(''))
      setSecondsLeft(RESEND_SECONDS)
      setStep('otp')

      setTimeout(() => otpRefs.current[0]?.focus(), 300)
    } catch (error) {
      showApiError('Request Failed', error, 'Unable to send OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Step 2 -> verify OTP
  const handleVerifyOtp = async () => {
    if (otpValue.length < OTP_LENGTH) {
      Alert.alert('Incomplete OTP', `Please enter the ${OTP_LENGTH}-digit code.`)
      return
    }

    try {
      setLoading(true)

      await axios.post(ENDPOINTS.verifyOtp, {
        email: email.trim(),
        otp: otpValue,
      })

      setStep('password')
    } catch (error) {
      showApiError('Invalid OTP', error, 'The code you entered is incorrect or expired.')
    } finally {
      setLoading(false)
    }
  }

  // Step 3 -> reset password
  const handleResetPassword = async () => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      Alert.alert(
        'Weak Password',
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      )
      return
    }

    if (password !== confirmPassword) {
      Alert.alert('Mismatch', 'Password and confirm password do not match.')
      return
    }

    try {
      setLoading(true)

      const response = await axios.post(ENDPOINTS.resetPassword, {
        email: email.trim(),
        otp: otpValue,
        password,
        password_confirmation: confirmPassword,
      })

      Toast.show({
        type: 'success',
        text1: 'Password Reset',
        text2: response?.data?.message || 'You can now log in with your new password.',
      })

      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      })
    } catch (error) {
      showApiError('Reset Failed', error, 'Unable to reset password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // ---------------------------------------------------------------
  // OTP input handling
  // ---------------------------------------------------------------
  const handleOtpChange = (text, index) => {
    const digits = text.replace(/\D/g, '')

    // Cleared
    if (!digits) {
      setOtp((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    // Typed one digit, or pasted several
    setOtp((prev) => {
      const next = [...prev]
      digits
        .slice(0, OTP_LENGTH - index)
        .split('')
        .forEach((d, i) => {
          next[index + i] = d
        })
      return next
    })

    const lastIndex = Math.min(index + digits.length, OTP_LENGTH - 1)
    otpRefs.current[lastIndex]?.focus()
  }

  const handleOtpKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      setOtp((prev) => {
        const next = [...prev]
        next[index - 1] = ''
        return next
      })
      otpRefs.current[index - 1]?.focus()
    }
  }

  // ---------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------
  const handleBack = () => {
    if (loading) return

    if (step === 'password') {
      setStep('otp')
    } else if (step === 'otp') {
      setStep('email')
    } else {
      navigation.goBack()
    }
  }

  // ---------------------------------------------------------------
  // Step content
  // ---------------------------------------------------------------
  const content = {
    email: {
      title: 'Forgot Password?',
      sub: "Enter the email linked to your account and we'll send you a one-time password (OTP).",
    },
    otp: {
      title: 'Enter OTP',
      sub: `We sent a ${OTP_LENGTH}-digit code to ${email.trim()}`,
    },
    password: {
      title: 'New Password',
      sub: 'Create a new password for your account.',
    },
  }[step]

  const renderSteps = () => (
    <View style={styles.stepsRow}>
      {STEPS.map((s, i) => {
        const currentIndex = STEPS.indexOf(step)
        const done = i < currentIndex
        const active = i === currentIndex

        return (
          <React.Fragment key={s}>
            <View
              style={[
                styles.stepDot,
                (done || active) && styles.stepDotActive,
              ]}
            >
              {done ? (
                <Ionicons name="checkmark" size={14} color={PRIMARY} />
              ) : (
                <Text
                  style={[
                    styles.stepDotText,
                    active && styles.stepDotTextActive,
                  ]}
                >
                  {i + 1}
                </Text>
              )}
            </View>

            {i < STEPS.length - 1 && (
              <View style={[styles.stepLine, done && styles.stepLineActive]} />
            )}
          </React.Fragment>
        )
      })}
    </View>
  )

  const renderEmailStep = () => (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>Email</Text>

      <View style={styles.inputWrapper}>
        <Ionicons
          name="mail-outline"
          size={20}
          color="rgba(255, 255, 255, 0.7)"
          style={styles.inputIcon}
        />

        <TextInput
          style={styles.input}
          placeholder="Enter your email"
          placeholderTextColor="rgba(255, 255, 255, 0.5)"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          returnKeyType="send"
          onSubmitEditing={() => handleSendOtp(false)}
        />
      </View>
    </View>
  )

  const renderOtpStep = () => (
    <View>
      <View style={styles.otpRow}>
        {otp.map((digit, index) => (
          <TextInput
            key={index}
            ref={(ref) => (otpRefs.current[index] = ref)}
            style={[styles.otpBox, digit !== '' && styles.otpBoxFilled]}
            value={digit}
            onChangeText={(text) => handleOtpChange(text, index)}
            onKeyPress={(e) => handleOtpKeyPress(e, index)}
            keyboardType="number-pad"
            maxLength={index === 0 ? OTP_LENGTH : 1} // first box allows paste
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            selectTextOnFocus
          />
        ))}
      </View>

      <View style={styles.resendRow}>
        <Text style={styles.resendLabel}>Didn't get the code? </Text>

        {secondsLeft > 0 ? (
          <Text style={styles.resendTimer}>Resend in {secondsLeft}s</Text>
        ) : (
          <TouchableOpacity
            onPress={() => handleSendOtp(true)}
            disabled={loading}
            activeOpacity={0.7}
          >
            <Text style={styles.resendLink}>Resend OTP</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )

  const renderPasswordStep = () => (
    <View>
      <View style={styles.inputContainer}>
        <Text style={styles.inputLabel}>New Password</Text>

        <View style={styles.inputWrapper}>
          <Ionicons
            name="lock-closed-outline"
            size={20}
            color="rgba(255, 255, 255, 0.7)"
            style={styles.inputIcon}
          />

          <TextInput
            style={styles.input}
            placeholder="Enter new password"
            placeholderTextColor="rgba(255, 255, 255, 0.5)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
          />

          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowPassword((p) => !p)}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color="rgba(255, 255, 255, 0.8)"
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>
          Use at least {MIN_PASSWORD_LENGTH} characters.
        </Text>
      </View>

      <View style={styles.inputContainer}>
        <Text style={styles.inputLabel}>Confirm Password</Text>

        <View
          style={[
            styles.inputWrapper,
            confirmPassword.length > 0 &&
              password !== confirmPassword &&
              styles.inputWrapperError,
          ]}
        >
          <Ionicons
            name="lock-closed-outline"
            size={20}
            color="rgba(255, 255, 255, 0.7)"
            style={styles.inputIcon}
          />

          <TextInput
            ref={confirmRef}
            style={styles.input}
            placeholder="Re-enter new password"
            placeholderTextColor="rgba(255, 255, 255, 0.5)"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleResetPassword}
          />

          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowConfirm((p) => !p)}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel={showConfirm ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color="rgba(255, 255, 255, 0.8)"
            />
          </TouchableOpacity>
        </View>

        {confirmPassword.length > 0 && password !== confirmPassword && (
          <Text style={styles.errorText}>Passwords do not match.</Text>
        )}
      </View>
    </View>
  )

  const buttonConfig = {
    email: { label: 'Send OTP', onPress: () => handleSendOtp(false) },
    otp: { label: 'Verify OTP', onPress: handleVerifyOtp },
    password: { label: 'Reset Password', onPress: handleResetPassword },
  }[step]

  // ---------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Back button */}
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.7}
          onPress={handleBack}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>

        {/* Header */}
        <View style={styles.headerSection}>
          <Image
            source={require('../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          {renderSteps()}

          <Text style={styles.title}>{content.title}</Text>
          <Text style={styles.subText}>{content.sub}</Text>
        </View>

        {/* Form */}
        <View style={styles.formSection}>
          {step === 'email' && renderEmailStep()}
          {step === 'otp' && renderOtpStep()}
          {step === 'password' && renderPasswordStep()}
        </View>

        {/* Actions */}
        <View style={styles.actionSection}>
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            activeOpacity={0.8}
            onPress={buttonConfig.onPress}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color={PRIMARY} />
            ) : (
              <Text style={styles.submitButtonText}>{buttonConfig.label}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backToLogin}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back-outline" size={16} color="#fff" />
            <Text style={styles.backToLoginText}>Back to Login</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export default ForgetPassword

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PRIMARY,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerSection: {
    alignItems: 'center',
    marginTop: 10,
  },
  logo: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#fff',
    marginBottom: 18,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  subText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: 10,
  },

  // Step indicator
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepDotActive: {
    backgroundColor: '#fff',
    borderColor: '#fff',
  },
  stepDotText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontWeight: '700',
  },
  stepDotTextActive: {
    color: PRIMARY,
  },
  stepLine: {
    width: 36,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    marginHorizontal: 6,
  },
  stepLineActive: {
    backgroundColor: '#fff',
  },

  // Form
  formSection: {
    marginVertical: 30,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  inputWrapperError: {
    borderColor: '#FF8A8A',
  },
  inputIcon: {
    marginLeft: 14,
  },
  input: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    color: '#fff',
    fontSize: 16,
  },
  eyeButton: {
    paddingHorizontal: 14,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hint: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    marginTop: 6,
  },
  errorText: {
    color: '#FF8A8A',
    fontSize: 12,
    marginTop: 6,
  },

  // OTP
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  otpBox: {
    width: 46,
    height: 56,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    padding: 0,
  },
  otpBoxFilled: {
    borderColor: '#fff',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  resendLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
  },
  resendTimer: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  resendLink: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },

  // Actions
  actionSection: {
    width: '100%',
    alignItems: 'center',
  },
  submitButton: {
    backgroundColor: '#fff',
    height: 54,
    borderRadius: 100,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 20,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: PRIMARY,
    fontSize: 18,
    fontWeight: 'bold',
  },
  backToLogin: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backToLoginText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 6,
    textDecorationLine: 'underline',
  },
})