// Décor animé (react-native-svg + reanimated) : sans intérêt dans les tests d'écrans.
jest.mock('@/components/brand/ThreadBackground', () => ({ ThreadBackground: () => null }));
// Photos cherchées sur Open Food Facts : pas de réseau dans les tests.
jest.mock('@/services/productImages', () => ({ useProductImage: () => null }));
