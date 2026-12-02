import { imageKey, pickImage } from '@/domain/productImage';

describe('photo trouvée par le nom', () => {
  it('normalise la clé', () => {
    expect(imageKey('Compote pommes 4x100g')).toBe('compote pommes');
    expect(imageKey('Crème fraîche')).toBe('creme fraiche');
  });
  it('prend le premier résultat qui contient le mot principal', () => {
    const hits = [
      { product_name: 'Sauce barbecue', image_front_small_url: 'https://images.openfoodfacts.org/a.jpg' },
      { product_name: 'Tomato Ketchup', image_front_small_url: 'https://images.openfoodfacts.org/b.jpg' },
    ];
    expect(pickImage('Ketchup heinz', hits)).toBe('https://images.openfoodfacts.org/b.jpg');
  });
  it('accepte le pluriel', () => {
    expect(pickImage('Courgettes', [{ product_name: 'Courgette bio', image_front_small_url: 'https://x/c.jpg' }])).toBe('https://x/c.jpg');
  });
  it("préfère les initiales à la photo d'un autre produit", () => {
    expect(pickImage('Camembert', [{ product_name: 'Brie de Meaux', image_front_small_url: 'https://x/d.jpg' }])).toBeNull();
    expect(pickImage('Ketchup', [{ product_name: 'Ketchup' }])).toBeNull();
    expect(pickImage('', [])).toBeNull();
  });
});
