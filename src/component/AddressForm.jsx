import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    Modal,
    StyleSheet,
    TextInput,
    ActivityIndicator,
    Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import SelectCountry from './SelectCountry';
import axios from '../services/axios';
import {
  getMessaging,
  registerDeviceForRemoteMessages,
  getToken,
  onMessage,
} from '@react-native-firebase/messaging';
import AsyncStorage from '@react-native-async-storage/async-storage';


const PRIMARY = '#0C3F80';
const PRIMARY_LIGHT = '#EAF1FA';
const ERROR = '#C62828';
const ERROR_BG = '#FDECEA';
const SUCCESS = '#1B7F3B';
const SUCCESS_BG = '#E7F6EC';

// Set to true if your backend needs State / Zip code
const SHOW_STATE_ZIP = false;

const DEFAULT_COUNTRY = { id: 158, code: 'NP', name: 'Nepal' };
const SUCCESS_CLOSE_DELAY = 1200;

const createEmptyForm = () => ({
    companyName: '',
    firstName: '',
    lastName: '',
    email: '',
    vatId: '',
    streetAddress: '',
    country: { ...DEFAULT_COUNTRY },
    state: '',
    city: '',
    zipCode: '',
    telephone: '',
});

// Maps API field names -> form field names (for server-side errors)
const API_FIELD_MAP = {
    company_name: 'companyName',
    first_name: 'firstName',
    last_name: 'lastName',
    email: 'email',
    vat_id: 'vatId',
    address: 'streetAddress',
    'address.0': 'streetAddress',
    'address[0]': 'streetAddress',
    country: 'country',
    state: 'state',
    city: 'city',
    postcode: 'zipCode',
    phone: 'telephone',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// =========================================
// Validation
// =========================================

const validate = form => {
    const errors = {};

    if (!form.firstName.trim()) {
        errors.firstName = 'Enter your first name';
    }

    if (!form.lastName.trim()) {
        errors.lastName = 'Enter your last name';
    }

    if (!form.email.trim()) {
        errors.email = 'Enter your email address';
    } else if (!EMAIL_REGEX.test(form.email.trim())) {
        errors.email = 'Enter a valid email address';
    }

    if (!form.streetAddress.trim()) {
        errors.streetAddress = 'Enter your street address';
    }

    if (!form.city.trim()) {
        errors.city = 'Enter your city';
    }

    const digits = form.telephone.replace(/\D/g, '');
    if (!form.telephone.trim()) {
        errors.telephone = 'Enter your phone number';
    } else if (digits.length < 7 || digits.length > 15) {
        errors.telephone = 'Enter a valid phone number';
    }

    return errors;
};

// =========================================
// Input
// =========================================

const Input = ({
    icon,
    label,
    value,
    onChangeText,
    placeholder,
    keyboardType = 'default',
    autoCapitalize = 'sentences',
    isRequired = false,
    error,
    editable = true,
}) => {
    const [focused, setFocused] = useState(false);

    return (
        <View style={styles.inputWrapper}>
            <View style={styles.labelRow}>
                <Text style={styles.label}>{label}</Text>
                {isRequired && <Text style={styles.required}>*</Text>}
            </View>

            <View
                style={[
                    styles.inputContainer,
                    focused && styles.inputContainerFocused,
                    !!error && styles.inputContainerError,
                    !editable && styles.inputContainerDisabled,
                ]}
            >
                <Ionicons
                    name={icon}
                    size={20}
                    color={error ? ERROR : focused ? PRIMARY : '#777'}
                    style={styles.inputIcon}
                />

                <TextInput
                    style={styles.input}
                    value={value ?? ''}
                    onChangeText={onChangeText}
                    placeholder={placeholder}
                    placeholderTextColor="#A0A0A0"
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    editable={editable}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                />
            </View>

            {!!error && (
                <View style={styles.errorRow}>
                    <Ionicons
                        name="alert-circle"
                        size={14}
                        color={ERROR}
                    />
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}
        </View>
    );
};

// =========================================
// Section title
// =========================================

const SectionTitle = ({ icon, title }) => (
    <View style={styles.sectionHeader}>
        <View style={styles.sectionIcon}>
            <Ionicons name={icon} size={16} color={PRIMARY} />
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
    </View>
);

// =========================================
// Banner (success / error)
// =========================================

const Banner = ({ type, message }) => {
    if (!message) {
        return null;
    }

    const isSuccess = type === 'success';

    return (
        <View
            style={[
                styles.banner,
                {
                    backgroundColor: isSuccess ? SUCCESS_BG : ERROR_BG,
                    borderColor: isSuccess ? SUCCESS : ERROR,
                },
            ]}
        >
            <Ionicons
                name={isSuccess ? 'checkmark-circle' : 'alert-circle'}
                size={22}
                color={isSuccess ? SUCCESS : ERROR}
            />
            <Text
                style={[
                    styles.bannerText,
                    { color: isSuccess ? SUCCESS : ERROR },
                ]}
            >
                {message}
            </Text>
        </View>
    );
};

// =========================================
// Main component
// =========================================

export default function AddressForm({
    onSuccess,
    address,
    type = 'default',
}) {
    const [addressModalVisible, setAddressModalVisible] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [formData, setFormData] = useState(createEmptyForm());

    const [fieldErrors, setFieldErrors] = useState({});
    const [banner, setBanner] = useState(null); // { type, message }
    const [submitting, setSubmitting] = useState(false);

    const scrollRef = useRef(null);
    const closeTimer = useRef(null);
    const submittingRef = useRef(false); // hard guard against double taps
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (closeTimer.current) {
                clearTimeout(closeTimer.current);
            }
        };
    }, []);

    // =========================================
    // Helpers
    // =========================================

    const resetFeedback = () => {
        setFieldErrors({});
        setBanner(null);
    };

    const scrollToTop = () => {
        scrollRef.current?.scrollToPosition?.(0, 0, true);
    };

    const populateForm = item => {
        if (!item) {
            setFormData(createEmptyForm());
            return;
        }

        setFormData({
            companyName: item.company_name ?? '',
            firstName: item.first_name ?? '',
            lastName: item.last_name ?? '',
            email: item.email ?? '',
            vatId: item.vat_id ?? '',

            streetAddress: Array.isArray(item.address)
                ? item.address.join(', ')
                : item.address ?? '',

            country: {
                id: item.country_id ?? DEFAULT_COUNTRY.id,
                code: item.country ?? DEFAULT_COUNTRY.code,
                name: item.country_name ?? DEFAULT_COUNTRY.name,
            },

            state: item.state ?? '',
            city: item.city ?? '',
            zipCode: item.postcode ?? '',
            telephone: item.phone ?? '',
        });
    };

    // =========================================
    // Open / close modal
    // =========================================

    const openAddModal = () => {
        resetFeedback();
        setEditMode(false);
        setFormData(createEmptyForm());
        setAddressModalVisible(true);
    };

    const openEditModal = () => {
        if (!address?.id) {
            return;
        }

        resetFeedback();
        setEditMode(true);
        populateForm(address);
        setAddressModalVisible(true);
    };

    const closeModal = useCallback(() => {
        if (submittingRef.current) {
            return; // don't close while saving
        }

        if (closeTimer.current) {
            clearTimeout(closeTimer.current);
            closeTimer.current = null;
        }

        setAddressModalVisible(false);
        setEditMode(false);
        resetFeedback();
    }, []);

    // =========================================
    // Input change
    // =========================================

    const handleInputChange = (key, value) => {
        setFormData(prev => ({ ...prev, [key]: value }));

        // clear this field's error as soon as the user edits it
        if (fieldErrors[key]) {
            setFieldErrors(prev => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
        }

        if (banner?.type === 'error') {
            setBanner(null);
        }
    };

    // =========================================
    // Parse API error
    // =========================================

    const parseApiError = error => {
        // No response -> network / timeout problem
        if (!error?.response) {
            return {
                message:
                    'Could not reach the server. Check your internet connection and try again.',
                fields: {},
            };
        }

        const { status, data } = error.response;
        const fields = {};

        if (data?.errors && typeof data.errors === 'object') {
            Object.entries(data.errors).forEach(([key, messages]) => {
                const formKey = API_FIELD_MAP[key];
                const text = Array.isArray(messages)
                    ? messages[0]
                    : String(messages);

                if (formKey && !fields[formKey]) {
                    fields[formKey] = text;
                }
            });
        }

        if (Object.keys(fields).length > 0) {
            return {
                message: 'Please fix the highlighted fields and try again.',
                fields,
            };
        }

        if (status === 401) {
            return {
                message: 'Your session has expired. Please log in again.',
                fields: {},
            };
        }

        if (status === 403) {
            return {
                message: 'You do not have permission to change this address.',
                fields: {},
            };
        }

        if (status === 404) {
            return {
                message: 'This address no longer exists. Close this window and refresh.',
                fields: {},
            };
        }

        if (status >= 500) {
            return {
                message: 'Something went wrong on our side. Please try again in a moment.',
                fields: {},
            };
        }

        return {
            message:
                data?.message ||
                'Could not save the address. Please try again.',
            fields: {},
        };
    };

    // =========================================
    // Submit
    // =========================================

    const updateDeviceToken = async (token) => {
    try {
      // Get FCM token
     

      // Get Bagisto customer auth token
    
      if (!token) {
        console.log('Customer auth token not found');
        return;
      }

      const response = await axios.post(
        `https://mccnp.com/api/v1/customer/device-token`,
        {
          device_token: token,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        }
      );

      console.log('Device token response:', response.data);

    } catch (error) {
      console.log(
        'FCM Token Error:',
        error.response?.status,
        error.response?.data || error.message
      );
    }
  };
  const requestToken = async () => {
      try {
        const messaging = getMessaging();
  
        await registerDeviceForRemoteMessages(messaging);
  
        const token = await getToken(messaging);
  
        console.log('FCM TOKEN:', token);
  
        updateDeviceToken(token)
        // Send token to your Laravel backend here
        // await axios.post('/save-fcm-token', { token });
  
      } catch (error) {
        console.log('FCM Token Error:', error);
      }
    };
    const handleSubmit = async () => {
        if (submittingRef.current) {
            return;
        }

        //  const authToken = await AsyncStorage.getItem('token');

         await requestToken();
        //  return;

        // 1. Client-side validation
        const errors = validate(formData);

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            setBanner({
                type: 'error',
                message: 'Please fix the highlighted fields.',
            });
            scrollToTop();
            return;
        }

        resetFeedback();
        submittingRef.current = true;
        setSubmitting(true);

        try {
            const payload = {
                company_name: formData.companyName.trim(),
                first_name: formData.firstName.trim(),
                last_name: formData.lastName.trim(),
                email: formData.email.trim(),

                address: [formData.streetAddress.trim()],

                country: formData.country?.code ?? DEFAULT_COUNTRY.code,

                state: formData.state.trim(),
                city: formData.city.trim(),
                postcode: formData.zipCode.trim(),

                phone: formData.telephone.trim(),

                default_address: 0,

                vat_id: formData.vatId.trim(),
            };

            const wasEdit = editMode && !!address?.id;

            const response = wasEdit
                ? await axios.put(`/customer/addresses/${address.id}`, payload)
                : await axios.post('/customer/addresses', payload);

            if (!mountedRef.current) {
                return;
            }

            // 2. Success feedback, then close
            setBanner({
                type: 'success',
                message: wasEdit
                    ? 'Billing address updated successfully.'
                    : 'Billing address saved successfully.',
            });
            scrollToTop();

            closeTimer.current = setTimeout(() => {
                if (!mountedRef.current) {
                    return;
                }

                submittingRef.current = false;
                setSubmitting(false);
                setAddressModalVisible(false);
                setEditMode(false);
                resetFeedback();
                onSuccess?.(response?.data);
            }, SUCCESS_CLOSE_DELAY);

            // keep button disabled until the modal closes
            return;
        } catch (error) {
            if (!mountedRef.current) {
                return;
            }

            // console.log('Address error:', error?.response?.data || error);

            // const { message, fields } = parseApiError(error);

            // setFieldErrors(fields);
            // setBanner({ type: 'error', message });
            // scrollToTop();
            console.group('Address API Error');
    console.log('Full error:', error);
    console.log('Error message:', error?.message);
    console.log('Response:', error?.response);
    console.log('Response data:', error?.response?.data);
    console.log('Status:', error?.response?.status);
    console.log('Request:', error?.request);
    console.groupEnd();

    const { message, fields } = parseApiError(error);

    setFieldErrors(fields);
    setBanner({ type: 'error', message });
    scrollToTop();
        }

        // only reached on error
        submittingRef.current = false;
        setSubmitting(false);
    };

    // =========================================
    // Action button (outside the modal)
    // =========================================

    const renderActionButton = () => {
        // PROFILE
        if (type === 'profile') {
            if (address?.id) {
                return (
                    <TouchableOpacity
                        style={styles.profileEditButton}
                        activeOpacity={0.7}
                        onPress={openEditModal}
                    >
                        <Ionicons
                            name="create-outline"
                            size={18}
                            color={PRIMARY}
                        />
                        <Text style={styles.profileEditText}>Edit</Text>
                    </TouchableOpacity>
                );
            }

            return (
                <TouchableOpacity
                    style={styles.addButton}
                    activeOpacity={0.85}
                    onPress={openAddModal}
                >
                    <Ionicons name="add" size={22} color="#fff" />
                    <Text style={styles.addText}>Add New Address</Text>
                </TouchableOpacity>
            );
        }

        // CHECKOUT / DEFAULT
        if (address?.id) {
            return (
                <TouchableOpacity
                    style={styles.editButton}
                    activeOpacity={0.7}
                    onPress={openEditModal}
                >
                    <Ionicons
                        name="create-outline"
                        size={16}
                        color={PRIMARY}
                    />
                    <Text style={styles.editText}>Edit</Text>
                </TouchableOpacity>
            );
        }

        return (
            <TouchableOpacity
                style={styles.button}
                onPress={openAddModal}
                activeOpacity={0.8}
            >
                <Ionicons name="add" size={30} color="#444" />
            </TouchableOpacity>
        );
    };

    const submitLabel = submitting
        ? banner?.type === 'success'
            ? 'Saved'
            : editMode
                ? 'Updating...'
                : 'Saving...'
        : editMode
            ? 'Update Billing Address'
            : 'Save Billing Address';

    const succeeded = banner?.type === 'success';

    // =========================================
    // Render
    // =========================================

    return (
        <View style={styles.container}>
            {renderActionButton()}

            <Modal
                visible={addressModalVisible}
                animationType="slide"
                transparent
                onRequestClose={closeModal}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContainer}>
                        {/* Drag handle */}
                        <View style={styles.handle} />

                        {/* Header */}
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalTitle}>
                                    {editMode
                                        ? 'Edit billing address'
                                        : 'Add billing address'}
                                </Text>
                                <Text style={styles.modalSubtitle}>
                                    Fields marked with * are required
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={[
                                    styles.closeButton,
                                    submitting && { opacity: 0.4 },
                                ]}
                                onPress={closeModal}
                                disabled={submitting}
                                hitSlop={{
                                    top: 10,
                                    bottom: 10,
                                    left: 10,
                                    right: 10,
                                }}
                            >
                                <Ionicons
                                    name="close"
                                    size={22}
                                    color="#444"
                                />
                            </TouchableOpacity>
                        </View>

                        <KeyboardAwareScrollView
                            ref={scrollRef}
                            enableOnAndroid
                            extraScrollHeight={120}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.scrollContent}
                        >
                            {/* Success / error banner */}
                            <Banner
                                type={banner?.type}
                                message={banner?.message}
                            />

                            {/* ---------- Contact ---------- */}
                            <SectionTitle
                                icon="person-circle-outline"
                                title="Contact details"
                            />

                            <View style={styles.row}>
                                <View style={styles.flexField}>
                                    <Input
                                        icon="person-outline"
                                        label="First name"
                                        value={formData.firstName}
                                        onChangeText={t =>
                                            handleInputChange('firstName', t)
                                        }
                                        placeholder="First name"
                                        autoCapitalize="words"
                                        isRequired
                                        error={fieldErrors.firstName}
                                        editable={!submitting}
                                    />
                                </View>

                                <View style={[styles.flexField, styles.rowGap]}>
                                    <Input
                                        icon="person-outline"
                                        label="Last name"
                                        value={formData.lastName}
                                        onChangeText={t =>
                                            handleInputChange('lastName', t)
                                        }
                                        placeholder="Last name"
                                        autoCapitalize="words"
                                        isRequired
                                        error={fieldErrors.lastName}
                                        editable={!submitting}
                                    />
                                </View>
                            </View>

                            <Input
                                icon="mail-outline"
                                label="Email"
                                value={formData.email}
                                onChangeText={t =>
                                    handleInputChange('email', t)
                                }
                                placeholder="name@example.com"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                isRequired
                                error={fieldErrors.email}
                                editable={!submitting}
                            />

                            <Input
                                icon="call-outline"
                                label="Telephone"
                                value={formData.telephone}
                                onChangeText={t =>
                                    handleInputChange('telephone', t)
                                }
                                placeholder="98XXXXXXXX"
                                keyboardType="phone-pad"
                                isRequired
                                error={fieldErrors.telephone}
                                editable={!submitting}
                            />

                            {/* ---------- Company ---------- */}
                            <SectionTitle
                                icon="business-outline"
                                title="Company (optional)"
                            />

                            <Input
                                icon="business-outline"
                                label="Company name"
                                value={formData.companyName}
                                onChangeText={t =>
                                    handleInputChange('companyName', t)
                                }
                                placeholder="Company name"
                                error={fieldErrors.companyName}
                                editable={!submitting}
                            />

                            <Input
                                icon="card-outline"
                                label="VAT ID"
                                value={formData.vatId}
                                onChangeText={t =>
                                    handleInputChange('vatId', t)
                                }
                                placeholder="VAT ID"
                                autoCapitalize="characters"
                                error={fieldErrors.vatId}
                                editable={!submitting}
                            />

                            {/* ---------- Address ---------- */}
                            <SectionTitle
                                icon="location-outline"
                                title="Address"
                            />

                            <Input
                                icon="location-outline"
                                label="Street address"
                                value={formData.streetAddress}
                                onChangeText={t =>
                                    handleInputChange('streetAddress', t)
                                }
                                placeholder="House no., street, area"
                                isRequired
                                error={fieldErrors.streetAddress}
                                editable={!submitting}
                            />

                            <View
                                pointerEvents={submitting ? 'none' : 'auto'}
                                style={submitting && { opacity: 0.6 }}
                            >
                                <SelectCountry
                                    value={formData.country}
                                    onChange={country =>
                                        setFormData(prev => ({
                                            ...prev,
                                            country,
                                        }))
                                    }
                                />
                            </View>

                            <Input
                                icon="business-outline"
                                label="City"
                                value={formData.city}
                                onChangeText={t =>
                                    handleInputChange('city', t)
                                }
                                placeholder="City"
                                autoCapitalize="words"
                                isRequired
                                error={fieldErrors.city}
                                editable={!submitting}
                            />

                            {SHOW_STATE_ZIP && (
                                <View style={styles.row}>
                                    <View style={styles.flexField}>
                                        <Input
                                            icon="map-outline"
                                            label="State"
                                            value={formData.state}
                                            onChangeText={t =>
                                                handleInputChange('state', t)
                                            }
                                            placeholder="State"
                                            autoCapitalize="words"
                                            error={fieldErrors.state}
                                            editable={!submitting}
                                        />
                                    </View>

                                    <View
                                        style={[styles.flexField, styles.rowGap]}
                                    >
                                        <Input
                                            icon="pin-outline"
                                            label="Zip code"
                                            value={formData.zipCode}
                                            onChangeText={t =>
                                                handleInputChange('zipCode', t)
                                            }
                                            placeholder="Zip code"
                                            keyboardType="numeric"
                                            error={fieldErrors.zipCode}
                                            editable={!submitting}
                                        />
                                    </View>
                                </View>
                            )}

                            {/* ---------- Submit ---------- */}
                            <TouchableOpacity
                                style={[
                                    styles.submitButton,
                                    succeeded && styles.submitButtonSuccess,
                                    submitting &&
                                        !succeeded &&
                                        styles.submitButtonDisabled,
                                ]}
                                onPress={handleSubmit}
                                disabled={submitting}
                                activeOpacity={0.8}
                            >
                                {submitting && !succeeded ? (
                                    <ActivityIndicator
                                        size="small"
                                        color="#fff"
                                    />
                                ) : (
                                    <Ionicons
                                        name={
                                            succeeded
                                                ? 'checkmark-circle'
                                                : editMode
                                                    ? 'checkmark-circle-outline'
                                                    : 'save-outline'
                                        }
                                        size={20}
                                        color="#fff"
                                    />
                                )}

                                <Text style={styles.submitButtonText}>
                                    {submitLabel}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.cancelButton}
                                onPress={closeModal}
                                disabled={submitting}
                                activeOpacity={0.7}
                            >
                                <Text
                                    style={[
                                        styles.cancelText,
                                        submitting && { opacity: 0.4 },
                                    ]}
                                >
                                    Cancel
                                </Text>
                            </TouchableOpacity>
                        </KeyboardAwareScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

// =========================================
// Styles
// =========================================

const styles = StyleSheet.create({
    container: {
        marginTop: 10,
    },

    // ---------- Default add button ----------

    button: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderStyle: 'dashed',
        borderRadius: 10,
        padding: 25,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F5F5F5',
    },

    // ---------- Profile add button ----------

    addButton: {
        position: 'absolute',
        left: 15,
        right: 15,
        bottom: 15,
        height: 52,
        borderRadius: 14,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
    },

    addText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
        marginLeft: 7,
    },

    // ---------- Profile edit ----------

    profileEditButton: {
        width: '100%',
        height: 40,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: PRIMARY,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFD',
        marginTop: -10,
    },

    profileEditText: {
        marginLeft: 5,
        color: PRIMARY,
        fontSize: 13,
        fontWeight: '700',
    },

    // ---------- Default edit ----------

    editButton: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 7,
        backgroundColor: '#F1F5FA',
    },

    editText: {
        marginLeft: 4,
        fontSize: 12,
        fontWeight: '700',
        color: PRIMARY,
    },

    // ---------- Modal ----------

    modalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },

    modalContainer: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 10,
        maxHeight: '92%',
    },

    handle: {
        alignSelf: 'center',
        width: 42,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#D8DCE2',
        marginBottom: 12,
    },

    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 12,
        marginBottom: 6,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#E3E6EB',
    },

    modalTitle: {
        fontSize: 19,
        fontWeight: '700',
        color: '#1A1A1A',
    },

    modalSubtitle: {
        marginTop: 2,
        fontSize: 12,
        color: '#777',
    },

    closeButton: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#F1F3F6',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 10,
    },

    scrollContent: {
        paddingTop: 8,
        paddingBottom: 40,
    },

    // ---------- Banner ----------

    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 6,
        marginTop: 4,
    },

    bannerText: {
        flex: 1,
        marginLeft: 10,
        fontSize: 13,
        fontWeight: '600',
        lineHeight: 18,
    },

    // ---------- Sections ----------

    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 14,
        marginBottom: 10,
    },

    sectionIcon: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: PRIMARY_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },

    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#222',
    },

    // ---------- Form ----------

    inputWrapper: {
        marginBottom: 12,
    },

    labelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },

    label: {
        color: '#333',
        fontSize: 13,
        fontWeight: '600',
    },

    required: {
        color: ERROR,
        opacity: 0.7,
        marginLeft: 3,
        fontWeight: '700',
    },

    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#DADDE3',
        borderRadius: 10,
        paddingHorizontal: 12,
        backgroundColor: '#FAFBFC',
        height: 50,
    },

    inputContainerFocused: {
        borderColor: PRIMARY,
        backgroundColor: '#fff',
        borderWidth: 1.5,
    },

    inputContainerError: {
        borderColor: ERROR,
        backgroundColor: '#FFF8F7',
    },

    inputContainerDisabled: {
        opacity: 0.6,
    },

    inputIcon: {
        marginRight: 10,
    },

    input: {
        flex: 1,
        fontSize: 15,
        color: '#222',
        paddingVertical: Platform.OS === 'ios' ? 12 : 0,
    },

    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 5,
    },

    errorText: {
        marginLeft: 4,
        fontSize: 12,
        color: ERROR,
        flex: 1,
    },

    row: {
        flexDirection: 'row',
    },

    flexField: {
        flex: 1,
    },

    rowGap: {
        marginLeft: 10,
    },

    // ---------- Submit ----------

    submitButton: {
        backgroundColor: PRIMARY,
        height: 52,
        borderRadius: 12,
        marginTop: 18,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },

    submitButtonDisabled: {
        backgroundColor: '#7C97BC',
    },

    submitButtonSuccess: {
        backgroundColor: SUCCESS,
    },

    submitButtonText: {
        color: '#fff',
        textAlign: 'center',
        fontWeight: '700',
        fontSize: 16,
        marginLeft: 8,
    },

    cancelButton: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        marginBottom: 10,
    },

    cancelText: {
        color: '#555',
        fontSize: 14,
        fontWeight: '600',
    },
});