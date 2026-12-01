import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    Image,
    TouchableOpacity,
    Pressable,
    ActivityIndicator,
    Dimensions,
    Alert,
} from 'react-native';

import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';

import axios from '../services/axios';
import CartService from '../services/cart';
import CartEvents from '../services/CartEvents';

const PRIMARY = '#0C3F80';
const PRIMARY_LIGHT = '#E8F0FB';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const DANGER = '#DC2626';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const CARD_GAP = 12;
const HORIZONTAL_PADDING = 15;
const CARD_WIDTH = (SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2;

const Products = ({ title, filters }) => {
    const navigation = useNavigation();

    const [products, setProducts] = useState([]);

    // { [productId]: { itemId, quantity } }  -> built from the server cart
    const [cartMap, setCartMap] = useState({});
    const [updatingProductId, setUpdatingProductId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    // ---------------------------------------------------------------
    // Data
    // ---------------------------------------------------------------
    const fetchProducts = useCallback(async () => {
        try {
            setLoading(true);
            setError(false);

            const res = await axios.get('/products', {
                params: { category_id: filters?.category_id },
            });

            setProducts(res.data?.data || []);
        } catch (err) {
            console.log('Fetch products error:', err?.response?.data || err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [filters?.category_id]);

    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    // Load the server cart and map product -> { cart item id, quantity }
    const syncCart = useCallback(async () => {
        try {
            const token = await AsyncStorage.getItem('token');

            if (!token) {
                setCartMap({});
                return;
            }

            const cart = await CartService.getServerCart();
            const map = {};

            (cart?.items || []).forEach((cartItem) => {
                const productId =
                    cartItem?.product_id ??
                    cartItem?.product?.product_id ??
                    cartItem?.product?.id;

                if (productId != null) {
                    map[productId] = {
                        itemId: cartItem.id,
                        quantity: Number(cartItem.quantity) || 0,
                    };
                }
            });

            setCartMap(map);
        } catch (err) {
            console.log('Sync cart error:', err?.response?.data || err);
        }
    }, []);

    // Re-sync every time the screen is focused (e.g. coming back from Cart)
    useFocusEffect(
        useCallback(() => {
            syncCart();
        }, [syncCart])
    );

    // ---------------------------------------------------------------
    // Cart actions (same endpoints as the Cart screen)
    // ---------------------------------------------------------------
    const showError = (message) =>
        Toast.show({ type: 'error', text1: 'Failed', text2: message });

    const handleAddToCart = async (product) => {
        if (updatingProductId === product.id) return;

        try {
            const token = await AsyncStorage.getItem('token');

            if (!token) {
                await CartService.addToLocalCart({ product }, 1);
                navigation.navigate('Login');
                return;
            }

            setUpdatingProductId(product.id);

            await CartService.addServerItem(
                { product_id: product.id.toString() },
                1
            );

            await syncCart();

            Toast.show({
                type: 'success',
                text1: 'Added to Cart',
                text2: `${product.name} has been added.`,
            });

            CartEvents.emit([]);
        } catch (err) {
            console.log('Add to cart error:', err?.response?.data || err);
            showError(
                err?.response?.data?.message || 'Unable to add product to cart.'
            );
        } finally {
            setUpdatingProductId(null);
        }
    };

    const updateQty = async (product, newQty) => {
        const entry = cartMap[product.id];
        if (!entry || updatingProductId === product.id) return;

        try {
            setUpdatingProductId(product.id);

            await axios.put('/customer/cart/update', {
                qty: { [entry.itemId]: newQty },
            });

            await syncCart();
            CartEvents.emit([]);
        } catch (err) {
            console.log('Update qty error:', err?.response?.data || err);
            showError(
                err?.response?.data?.message || 'Unable to update quantity.'
            );
        } finally {
            setUpdatingProductId(null);
        }
    };

    const increaseCartQty = (product) => {
        const entry = cartMap[product.id];
        if (!entry) return;
        updateQty(product, entry.quantity + 1);
    };

    const removeFromCart = (product) => {
        const entry = cartMap[product.id];
        if (!entry) return;

        Alert.alert(
            'Remove Item',
            'Are you sure you want to remove this item from your cart?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setUpdatingProductId(product.id);

                            await axios.delete(
                                `/customer/cart/remove/${entry.itemId}`
                            );

                            Toast.show({
                                type: 'success',
                                text1: 'Item Removed',
                                text2: 'Item has been removed from your cart.',
                            });

                            await syncCart();
                            CartEvents.emit([]);
                        } catch (err) {
                            console.log(
                                'Remove cart item error:',
                                err?.response?.data || err
                            );
                            showError(
                                err?.response?.data?.message ||
                                    'Unable to remove item from cart.'
                            );
                        } finally {
                            setUpdatingProductId(null);
                        }
                    },
                },
            ]
        );
    };

    const decreaseCartQty = (product) => {
        const entry = cartMap[product.id];
        if (!entry) return;

        if (entry.quantity <= 1) {
            removeFromCart(product); // quantity would hit 0 -> remove
            return;
        }

        updateQty(product, entry.quantity - 1);
    };

    // ---------------------------------------------------------------
    // UI pieces
    // ---------------------------------------------------------------
    const renderCartButton = (item) => {
        const quantity = cartMap[item.id]?.quantity || 0;
        const isUpdating = updatingProductId === item.id;
        const inStock = !!item.in_stock;

        // Quantity stepper
        if (quantity > 0) {
            return (
                <View style={styles.stepper}>
                    <TouchableOpacity
                        style={styles.stepperButton}
                        onPress={() => decreaseCartQty(item)}
                        disabled={isUpdating}
                        activeOpacity={0.7}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons
                            name={quantity === 1 ? 'trash-outline' : 'remove'}
                            size={18}
                            color="#fff"
                        />
                    </TouchableOpacity>

                    <View style={styles.stepperValue}>
                        {isUpdating ? (
                            <ActivityIndicator size="small" color={PRIMARY} />
                        ) : (
                            <Text style={styles.stepperText}>{quantity}</Text>
                        )}
                    </View>

                    <TouchableOpacity
                        style={styles.stepperButton}
                        onPress={() => increaseCartQty(item)}
                        disabled={isUpdating || !inStock}
                        activeOpacity={0.7}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="add" size={18} color="#fff" />
                    </TouchableOpacity>
                </View>
            );
        }

        // Add to cart button
        return (
            <TouchableOpacity
                style={[styles.addButton, !inStock && styles.addButtonDisabled]}
                onPress={() => handleAddToCart(item)}
                disabled={!inStock || isUpdating}
                activeOpacity={0.8}
            >
                {isUpdating ? (
                    <ActivityIndicator size="small" color="#fff" />
                ) : (
                    <>
                        <Ionicons
                            name={inStock ? 'cart-outline' : 'close-circle-outline'}
                            size={18}
                            color={inStock ? '#fff' : TEXT_MUTED}
                        />
                        <Text
                            style={[
                                styles.addButtonText,
                                !inStock && styles.addButtonTextDisabled,
                            ]}
                        >
                            {inStock ? 'Add to Cart' : 'Out of Stock'}
                        </Text>
                    </>
                )}
            </TouchableOpacity>
        );
    };

    const renderProduct = ({ item }) => {
        const inStock = !!item.in_stock;

        return (
            <Pressable
                style={({ pressed }) => [
                    styles.card,
                    pressed && styles.cardPressed,
                ]}
                onPress={() =>
                    navigation.navigate('ProductShow', { id: item.id })
                }
            >
                {/* Image */}
                <View style={styles.imageWrapper}>
                    <Image
                        source={
                            item?.images?.[0]?.url
                                ? { uri: item.images[0].url }
                                : require('./../../assets/images/user.png')
                        }
                        style={[styles.image, !inStock && styles.imageDimmed]}
                        resizeMode="contain"
                    />

                    {!inStock && (
                        <View style={styles.stockBadge}>
                            <Text style={styles.stockText}>Out of Stock</Text>
                        </View>
                    )}
                </View>

                {/* Info */}
                <View style={styles.productInfo}>
                    <Text style={styles.name} numberOfLines={2}>
                        {item.name}
                    </Text>

                    <Text style={styles.price}>{item.formatted_price}</Text>
                </View>

                {/* Cart controls */}
                <View style={styles.actionWrapper}>{renderCartButton(item)}</View>
            </Pressable>
        );
    };

    const renderSkeleton = () => (
        <View style={styles.skeletonRow}>
            {[0, 1].map((i) => (
                <View key={i} style={styles.skeletonCard}>
                    <View style={styles.skeletonImage} />
                    <View style={styles.skeletonLine} />
                    <View style={[styles.skeletonLine, { width: '50%' }]} />
                    <View style={styles.skeletonButton} />
                </View>
            ))}
        </View>
    );

    const renderEmpty = () => {
        if (error) {
            return (
                <View style={styles.stateBox}>
                    <Ionicons
                        name="cloud-offline-outline"
                        size={32}
                        color={TEXT_MUTED}
                    />
                    <Text style={styles.stateText}>
                        Couldn't load products.
                    </Text>
                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={fetchProducts}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="refresh" size={16} color="#fff" />
                        <Text style={styles.retryText}>Try again</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        return (
            <View style={styles.stateBox}>
                <Ionicons name="basket-outline" size={32} color={TEXT_MUTED} />
                <Text style={styles.stateText}>No products found.</Text>
            </View>
        );
    };

    // ---------------------------------------------------------------
    // Render
    // ---------------------------------------------------------------
    return (
        <View style={styles.container}>
            <View style={styles.headingRow}>
                <Text
                    style={styles.heading}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                >
                    {title}
                </Text>

                <TouchableOpacity
                    style={styles.viewAllButton}
                    onPress={() =>
                        navigation.navigate('AllProduct', {
                            categoryId: filters?.category_id,
                        })
                    }
                    activeOpacity={0.7}
                >
                    <Text style={styles.viewAll}>View All</Text>
                    <Ionicons name="chevron-forward" size={14} color={PRIMARY} />
                </TouchableOpacity>
            </View>

            {loading ? (
                renderSkeleton()
            ) : (
                <FlatList
                    data={products}
                    renderItem={renderProduct}
                    keyExtractor={(item) => item.id.toString()}
                    extraData={[cartMap, updatingProductId]}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={CARD_WIDTH + CARD_GAP}
                    decelerationRate="fast"
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={renderEmpty}
                />
            )}
        </View>
    );
};

export default Products;

const styles = StyleSheet.create({
    container: {
        marginTop: 20,
    },

    // Header
    headingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: HORIZONTAL_PADDING,
        marginBottom: 14,
    },

    heading: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        color: TEXT_DARK,
        marginRight: 10,
    },

    viewAllButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRIMARY_LIGHT,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },

    viewAll: {
        color: PRIMARY,
        fontWeight: '600',
        fontSize: 13,
        marginRight: 2,
    },

    list: {
        paddingHorizontal: HORIZONTAL_PADDING,
        paddingBottom: 15,
    },

    // Card
    card: {
        width: CARD_WIDTH,
        backgroundColor: '#fff',
        marginRight: CARD_GAP,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#EEF0F3',
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.07,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        overflow: 'hidden',
    },

    cardPressed: {
        opacity: 0.92,
        transform: [{ scale: 0.99 }],
    },

    imageWrapper: {
        backgroundColor: '#F7F8FA',
        padding: 10,
    },

    image: {
        width: '100%',
        height: 130,
    },

    imageDimmed: {
        opacity: 0.45,
    },

    stockBadge: {
        position: 'absolute',
        top: 8,
        left: 8,
        backgroundColor: DANGER,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },

    stockText: {
        color: '#fff',
        fontWeight: '700',
        fontSize: 10,
    },

    // Info
    productInfo: {
        paddingHorizontal: 12,
        paddingTop: 10,
    },

    name: {
        fontSize: 13,
        fontWeight: '600',
        color: '#374151',
        minHeight: 36,
        lineHeight: 18,
    },

    price: {
        fontSize: 15,
        fontWeight: '800',
        color: PRIMARY,
        marginTop: 6,
    },

    // Cart controls
    actionWrapper: {
        paddingHorizontal: 10,
        paddingTop: 10,
        paddingBottom: 12,
    },

    addButton: {
        height: 40,
        borderRadius: 12,
        backgroundColor: PRIMARY,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },

    addButtonDisabled: {
        backgroundColor: '#E5E7EB',
    },

    addButtonText: {
        color: '#fff',
        marginLeft: 6,
        fontWeight: '700',
        fontSize: 13,
    },

    addButtonTextDisabled: {
        color: TEXT_MUTED,
    },

    stepper: {
        height: 40,
        borderRadius: 12,
        backgroundColor: PRIMARY,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        overflow: 'hidden',
    },

    stepperButton: {
        width: 42,
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },

    stepperValue: {
        flex: 1,
        height: 32,
        marginVertical: 4,
        borderRadius: 8,
        backgroundColor: '#fff',
        justifyContent: 'center',
        alignItems: 'center',
    },

    stepperText: {
        fontSize: 15,
        fontWeight: '800',
        color: PRIMARY,
    },

    // Loading skeleton
    skeletonRow: {
        flexDirection: 'row',
        paddingHorizontal: HORIZONTAL_PADDING,
    },

    skeletonCard: {
        width: CARD_WIDTH,
        marginRight: CARD_GAP,
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 10,
        borderWidth: 1,
        borderColor: '#EEF0F3',
    },

    skeletonImage: {
        height: 130,
        borderRadius: 12,
        backgroundColor: '#F1F3F5',
        marginBottom: 12,
    },

    skeletonLine: {
        height: 12,
        width: '90%',
        borderRadius: 6,
        backgroundColor: '#F1F3F5',
        marginBottom: 8,
    },

    skeletonButton: {
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F1F3F5',
        marginTop: 6,
    },

    // Empty / error
    stateBox: {
        width: SCREEN_WIDTH - HORIZONTAL_PADDING * 2,
        alignItems: 'center',
        paddingVertical: 30,
    },

    stateText: {
        marginTop: 8,
        color: TEXT_MUTED,
        fontSize: 14,
    },

    retryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRIMARY,
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 10,
        marginTop: 12,
    },

    retryText: {
        color: '#fff',
        fontWeight: '600',
        marginLeft: 6,
    },
});