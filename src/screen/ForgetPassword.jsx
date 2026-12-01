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
  Linking,
} from 'react-native'
import React, { useEffect, useState } from 'react'
import Ionicons from 'react-native-vector-icons/Ionicons'
import Toast from 'react-native-toast-message'
import axios from '../services/axios'

const PRIMARY = '#0C3F80'
const RESEND_SECONDS = 30

const ForgetPassword = ({ navigation }) => {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  // Resend countdown
  useEffect(() => {
    if (secondsLeft <= 0) return

    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  // POST /customer/forgot-password  (multipart/form-data: email)
  const handleSubmit = async () => {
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

      const formData = new FormData()
      formData.append('email', trimmed)

      const response = await axios.post('/customer/forgot-password', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/json',
        },
      })

      setSent(true)
      setSecondsLeft(RESEND_SECONDS)

      Toast.show({
        type: 'success',
        text1: 'Email Sent',
        text2:
          response?.data?.message ||
          'We have e-mailed your reset password link.',
      })
    } catch (error) {
      console.log(error.response?.data || error)

      // 400 -> "We can't find a user with that e-mail address."
      Alert.alert(
        'Request Failed',
        error.response?.data?.message ||
          'Unable to send reset link. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  const openMailApp = () => {
    Linking.openURL('mailto:').catch(() =>
      Alert.alert('Unable to open', 'Please open your email app manually.')
    )
  }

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
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>

        {/* Top Branding Section */}
        <View style={styles.headerSection}>
          <Image
            source={require('../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.title}>Forgot Password?</Text>
          <Text style={styles.subText}>
            Enter the email linked to your account and we'll send you a link to
            reset your password.
          </Text>
        </View>

        {/* Form */}
        <View style={styles.formSection}>
          {sent ? (
            <View style={styles.successBox}>
              <View style={styles.successIcon}>
                <Ionicons name="mail-outline" size={30} color="#fff" />
              </View>

              <Text style={styles.successTitle}>Check your email</Text>
              <Text style={styles.successText}>
                We've sent a password reset link to{'\n'}
                <Text style={styles.successEmail}>{email.trim()}</Text>
              </Text>

              {/* <TouchableOpacity
                style={styles.openMailButton}
                onPress={openMailApp}
                activeOpacity={0.8}
              >
                <Ionicons name="open-outline" size={16} color={PRIMARY} />
                <Text style={styles.openMailText}>Open Email App</Text>
              </TouchableOpacity> */}

              <View style={styles.resendRow}>
                <Text style={styles.resendLabel}>Didn't get it? </Text>

                {secondsLeft > 0 ? (
                  <Text style={styles.resendTimer}>Resend in {secondsLeft}s</Text>
                ) : (
                  <TouchableOpacity
                    onPress={handleSubmit}
                    disabled={loading}
                    activeOpacity={0.7}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.resendLink}>Resend link</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={styles.changeEmailButton}
                onPress={() => setSent(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.changeEmailText}>Use a different email</Text>
              </TouchableOpacity>
            </View>
          ) : (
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
                  onSubmitEditing={handleSubmit}
                />
              </View>
            </View>
          )}
        </View>

        {/* Actions */}
        <View style={styles.actionSection}>
          {!sent && (
            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              activeOpacity={0.8}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={PRIMARY} />
              ) : (
                <Text style={styles.submitButtonText}>Send Reset Link</Text>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.backToLogin}
            onPress={() => navigation.goBack()}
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
    backgroundColor: PRIMARY, // Deep Blue Background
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
    marginTop: 20,
  },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#fff',
    marginBottom: 16,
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
  formSection: {
    marginVertical: 30,
  },
  inputContainer: {
    marginBottom: 10,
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

  // Success state
  successBox: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 24,
  },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  successTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  successText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  successEmail: {
    color: '#fff',
    fontWeight: '700',
  },
  openMailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 25,
    marginTop: 18,
  },
  openMailText: {
    color: PRIMARY,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
  },
  resendLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
  },
  resendTimer: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  resendLink: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },
  changeEmailButton: {
    marginTop: 14,
  },
  changeEmailText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
})