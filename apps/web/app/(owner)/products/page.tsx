"use client";

import { formatGhs } from "@ka-book/shared";
import { useMemo, useState } from "react";
import { AmountField } from "@/components/AmountField";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Keypad } from "@/components/Keypad";
import { Sheet } from "@/components/Sheet";
import {
  useCreateProduct,
  useProducts,
  useUpdateProduct,
  useUploadProductPhoto,
  type ApiProduct,
} from "@/hooks/useProducts";
import { WebApiError } from "@/lib/api/axios";

const DEFAULT_CATEGORIES = [
  "Grains & Rice",
  "Cooking Oil",
  "Beverages",
  "Dairy & Bakery",
  "Toiletries",
  "Other",
];

export default function ProductsPage() {
  const { data: products = [], isLoading } = useProducts();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const uploadPhoto = useUploadProductPhoto();

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ApiProduct | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Grains & Rice");
  const [rawPrice, setRawPrice] = useState("");
  const [pricePesewas, setPricePesewas] = useState(0);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (categoryFilter === "All") return products;
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter]);

  function openCreate() {
    setEditing(null);
    setName("");
    setCategory("Grains & Rice");
    setRawPrice("");
    setPricePesewas(0);
    setPhotoUrl(null);
    setFormError(null);
    setSheetOpen(true);
  }

  function openEdit(product: ApiProduct) {
    setEditing(product);
    setName(product.name);
    setCategory(product.category);
    const cedisStr = (product.pricePesewas / 100).toFixed(2);
    setRawPrice(cedisStr);
    setPricePesewas(product.pricePesewas);
    setPhotoUrl(product.photoUrl);
    setFormError(null);
    setSheetOpen(true);
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    try {
      const publicUrl = await uploadPhoto.mutateAsync(file);
      setPhotoUrl(publicUrl);
    } catch (err) {
      setFormError(
        err instanceof WebApiError
          ? err.message
          : "Photo upload failed. Check image size (max 2MB) and try again.",
      );
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !category.trim() || pricePesewas <= 0) {
      setFormError("Enter item name, category, and a price above GH₵ 0.00.");
      return;
    }
    setFormError(null);
    try {
      if (editing) {
        await updateProduct.mutateAsync({
          id: editing.id,
          name: name.trim(),
          category: category.trim(),
          pricePesewas,
          photoUrl,
        });
      } else {
        await createProduct.mutateAsync({
          name: name.trim(),
          category: category.trim(),
          pricePesewas,
          photoUrl,
        });
      }
      setSheetOpen(false);
    } catch (err) {
      setFormError(
        err instanceof WebApiError ? err.message : "Could not save item.",
      );
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="type-overline text-ink-brand">CATALOGUE</p>
          <h1 className="type-h1 mt-1 text-ink">Shop items</h1>
        </div>
        <Button variant="primary" size="medium" onClick={openCreate}>
          <Icon name="plus" size={18} />
          <span>Add item</span>
        </Button>
      </div>

      {/* Category filter chips */}
      {products.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-semibold ${
                categoryFilter === cat
                  ? "bg-brand text-on-brand"
                  : "border border-line bg-surface text-ink-secondary hover:bg-subtle"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-[var(--radius-md)] bg-surface"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center rounded-[22px] border border-line bg-surface px-6 py-10 text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
            <Icon name="bag" size={26} />
          </span>
          <h2 className="type-h2 mt-4 text-ink">No items in your catalogue</h2>
          <p className="mt-1.5 max-w-[320px] text-[15px] text-ink-secondary">
            Add your shop items so customers can order on credit from their
            page.
          </p>
          <Button
            variant="primary"
            size="large"
            className="mt-6"
            onClick={openCreate}
          >
            <Icon name="plus" size={18} />
            <span>Add first item</span>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className={`flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-surface p-3.5 ${
                !product.active ? "opacity-65" : ""
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {product.photoUrl ? (
                  <img
                    src={product.photoUrl}
                    alt={product.name}
                    className="h-12 w-12 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-secondary">
                    <Icon name="bag" size={20} />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15px] font-bold text-ink">
                      {product.name}
                    </p>
                    {!product.active && <Badge variant="neutral">Hidden</Badge>}
                  </div>
                  <p className="text-[12px] font-medium text-ink-secondary">
                    {product.category}
                  </p>
                  <p className="mt-0.5 text-[14px] font-extrabold tabular-nums text-ink-brand">
                    {formatGhs(product.pricePesewas)}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="medium"
                  onClick={() => openEdit(product)}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="medium"
                  onClick={() =>
                    void updateProduct.mutateAsync({
                      id: product.id,
                      active: !product.active,
                    })
                  }
                >
                  {product.active ? "Hide" : "Show"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Product Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit item" : "Add shop item"}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="prod-name" className="text-[14px] font-semibold">
              Item name *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              placeholder="e.g. Perfumed Rice 5kg"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prod-cat" className="text-[14px] font-semibold">
              Category *
            </label>
            <input
              id="prod-cat"
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                    category === cat
                      ? "bg-brand text-on-brand"
                      : "border border-line bg-surface text-ink-secondary"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <AmountField
            pesewas={pricePesewas}
            rawInput={rawPrice}
            label="Item price"
            tone="brand"
          />

          <Keypad
            value={rawPrice}
            onChange={(nextRaw, nextPesewas) => {
              setRawPrice(nextRaw);
              setPricePesewas(nextPesewas);
            }}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prod-photo" className="text-[14px] font-semibold">
              Item photo (optional)
            </label>
            <input
              id="prod-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoSelected(e)}
              className="text-[13px] text-ink-secondary"
            />
            {uploadPhoto.isPending && (
              <p className="text-[12px] text-ink-brand">Uploading photo...</p>
            )}
            {photoUrl && (
              <p className="text-[12px] font-medium text-success">
                Photo attached
              </p>
            )}
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
            >
              {formError}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            loading={createProduct.isPending || updateProduct.isPending}
          >
            {editing ? "Save item" : "Add item"}
          </Button>
        </form>
      </Sheet>
    </main>
  );
}
