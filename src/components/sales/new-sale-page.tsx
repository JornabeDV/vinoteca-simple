"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Wine,
  Check,
  Loader2,
  Package,
  ArrowRight,
  History,
  Banknote,
  CreditCard,
  Landmark,
  Smartphone,
  Wallet,
  Receipt,
  Tag,
  Percent,
  ChevronDown,
  User,
  Beer,
  Droplets,
  Flame,
  GlassWater,
  Martini,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { createSale } from "@/lib/actions";
import { cn, formatPrice, getPaymentMethodLabel, paymentMethodLabels } from "@/lib/utils";
import { toast } from "sonner";
import { QuickProductDialog } from "./quick-product-dialog";
import { PromotionPickerDialog } from "./promotion-picker-dialog";
import { ReceiptDialog } from "./receipt-actions";
import type { ReceiptBusiness, ReceiptSale } from "@/lib/receipt-pdf";

interface CartItem {
  /** Identifica la línea del carrito: una promo a elección puede repetirse con otros productos */
  cartId: string;
  id: string;
  type: "product" | "promotion";
  name: string;
  brand?: string;
  style?: string;
  salePrice: number;
  quantity: number;
  availableStock: number;
  image?: string;
  promotionType?: "FIXED" | "DYNAMIC";
  requiredItemCount?: number;
  promotionItems?: { productId: string; quantity: number }[];
}

export function NewSalePage({
  products,
  promotions = [],
  customers = [],
  userRole,
  business,
}: {
  products: any[];
  promotions?: any[];
  customers?: any[];
  userRole?: string;
  business?: ReceiptBusiness | null;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"products" | "promotions">("products");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [isAccountSale, setIsAccountSale] = useState(false);
  const [isCustomerExpanded, setIsCustomerExpanded] = useState(false);
  const [isPaymentExpanded, setIsPaymentExpanded] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<keyof typeof paymentMethodLabels>("CASH");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountPercentage, setDiscountPercentage] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localProducts, setLocalProducts] = useState<any[]>(products);
  const [receiptSale, setReceiptSale] = useState<ReceiptSale | null>(null);

  const canCreateProduct = userRole === "OWNER";

  // Extract unique categories for filter chips
  const categories = useMemo(() => {
    const cats = new Set<string>();
    localProducts.forEach((p) => {
      if (p.status === "ACTIVE" && p.currentStock > 0) {
        cats.add(p.category?.name);
      }
    });
    return Array.from(cats).sort();
  }, [localProducts]);

  // Available promotions with computed max quantity based on stock
  const availablePromotions = useMemo(() => {
    return promotions
      .filter((p) => p.status === "ACTIVE")
      .map((promo) => {
        const isDynamic = promo.type === "DYNAMIC";
        const items = promo.items || [];

        if (isDynamic) {
          const required = promo.requiredItemCount || 0;

          const eligibleWithStock = items
            .map((item: any) => localProducts.find((p) => p.id === item.productId))
            .filter((product: any, index: number, self: any[]) => {
              return product && product.currentStock > 0 && self.indexOf(product) === index;
            });

          const hasEnoughOptions = eligibleWithStock.length >= required;
          if (!hasEnoughOptions) {
            return { ...promo, availableStock: 0 };
          }

          const maxQty = eligibleWithStock.reduce((min: number, product: any) => {
            return Math.min(min, Math.floor(product.currentStock / required));
          }, Infinity);

          return { ...promo, availableStock: maxQty === Infinity ? 0 : maxQty };
        }

        const maxQty = items.reduce((min: number, item: any) => {
          const product = localProducts.find((p) => p.id === item.productId);
          if (!product) return 0;
          const possible = Math.floor(product.currentStock / item.quantity);
          return Math.min(min, possible);
        }, Infinity);
        return { ...promo, availableStock: maxQty === Infinity ? 0 : maxQty };
      })
      .filter((p) => p.availableStock > 0);
  }, [promotions, localProducts]);

  // Filter products
  const filteredProducts = useMemo(() => {
    return localProducts.filter((p) => {
      if (p.status !== "ACTIVE" || p.currentStock <= 0) return false;
      if (selectedCategory && p.category?.name !== selectedCategory) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          p.name?.toLowerCase().includes(q) ||
          p.brand?.toLowerCase().includes(q) ||
          p.style?.toLowerCase().includes(q) ||
          p.category?.name?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [localProducts, selectedCategory, search]);

  // Filter promotions
  const filteredPromotions = useMemo(() => {
    if (!search) return availablePromotions;
    const q = search.toLowerCase();
    return availablePromotions.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.items?.some((i: any) => i.product?.name?.toLowerCase().includes(q))
    );
  }, [availablePromotions, search]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.salePrice * item.quantity, 0);
  const discountAmount = Math.round((subtotal * discountPercentage) / 100);
  const total = subtotal - discountAmount;

  function handleProductCreated(product: any) {
    setLocalProducts((prev) => [product, ...prev]);
    // Highlight the new product in the grid
    setSearch(product.name);
    setSelectedCategory(null);
    setViewMode("products");
  }

  function addProductToCart(product: any) {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id && item.type === "product");
      if (existing) {
        if (existing.quantity >= existing.availableStock) {
          toast.error("Stock insuficiente");
          return prev;
        }
        return prev.map((item) =>
          item.id === product.id && item.type === "product"
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          cartId: `product:${product.id}`,
          id: product.id,
          type: "product",
          name: product.name,
          brand: product.brand,
          style: product.style,
          salePrice: Number(product.salePrice),
          quantity: 1,
          availableStock: product.currentStock,
          image: product.image,
        },
      ];
    });
  }

  function addPromotionToCart(promotion: any, selectedItems?: { productId: string; quantity: number }[]) {
    const isDynamic = promotion.type === "DYNAMIC";
    const promotionItems: { productId: string; quantity: number }[] = isDynamic
      ? selectedItems || []
      : promotion.items.map((i: any) => ({
          productId: i.productId,
          quantity: i.quantity,
        }));

    // En una promo a elección, cada combinación de productos es una línea distinta
    // y su stock depende solo de los productos elegidos
    const cartId = isDynamic
      ? `promotion:${promotion.id}:${promotionItems
          .map((i) => `${i.productId}x${i.quantity}`)
          .sort()
          .join(",")}`
      : `promotion:${promotion.id}`;
    const availableStock = isDynamic
      ? promotionItems.reduce((min, item) => {
          const product = localProducts.find((p) => p.id === item.productId);
          return Math.min(min, product ? Math.floor(product.currentStock / item.quantity) : 0);
        }, Infinity)
      : promotion.availableStock;

    setCart((prev) => {
      const existing = prev.find((item) => item.cartId === cartId);
      if (existing) {
        if (existing.quantity >= existing.availableStock) {
          toast.error("Stock insuficiente");
          return prev;
        }
        return prev.map((item) =>
          item.cartId === cartId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }

      return [
        ...prev,
        {
          cartId,
          id: promotion.id,
          type: "promotion",
          name: promotion.name,
          salePrice: Number(promotion.salePrice),
          quantity: 1,
          availableStock: availableStock === Infinity ? 0 : availableStock,
          image: isDynamic
            ? localProducts.find((p) => p.id === promotionItems[0]?.productId)?.image
            : promotion.items?.[0]?.product?.image,
          promotionType: promotion.type,
          requiredItemCount: promotion.requiredItemCount,
          promotionItems,
        },
      ];
    });
  }

  function updateQuantity(cartId: string, delta: number) {
    setCart((prev) =>
      prev.map((item) => {
        if (item.cartId === cartId) {
          const newQty = item.quantity + delta;
          if (newQty < 1) return item;
          if (newQty > item.availableStock) {
            toast.error("Stock insuficiente");
            return item;
          }
          return { ...item, quantity: newQty };
        }
        return item;
      })
    );
  }

  function removeFromCart(cartId: string) {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  }

  function clearCart() {
    setCart([]);
    setPaymentMethod("CASH");
    setIsAccountSale(false);
    setSelectedCustomerId("");
    setDiscountPercentage(0);
  }

  function ProductTypeIcon({
    type,
    category,
    className,
  }: {
    type: string;
    category?: string;
    className?: string;
  }) {
    const props = { className: cn("text-muted-foreground/60", className) };

    if (category?.toLowerCase() === "aperitivo") {
      return <Martini {...props} />;
    }

    switch (type) {
      case "BEER":
        return <Beer {...props} />;
      case "SPIRIT":
        return <Flame {...props} />;
      case "WATER":
        return <Droplets {...props} />;
      case "NON_ALCOHOLIC":
        return <GlassWater {...props} />;
      case "OTHER":
        return <Package {...props} />;
      case "WINE":
      default:
        return <Wine {...props} />;
    }
  }

  function handlePaymentMethodChange(value: keyof typeof paymentMethodLabels) {
    setPaymentMethod(value);
    if (value === "ACCOUNT") {
      setIsAccountSale(true);
    } else {
      setIsAccountSale(false);
      setSelectedCustomerId("");
    }
  }

  function handleAccountSaleChange(checked: boolean) {
    setIsAccountSale(checked);
    if (checked) {
      setPaymentMethod("ACCOUNT");
    } else {
      setPaymentMethod("CASH");
      setSelectedCustomerId("");
    }
  }

  async function handleSubmit() {
    if (cart.length === 0) {
      toast.error("Agrega al menos un producto");
      return;
    }
    if (!session?.user?.id) {
      toast.error("Debes iniciar sesion");
      return;
    }
    if (isAccountSale && !selectedCustomerId) {
      toast.error("Seleccioná un cliente para la cuenta corriente");
      return;
    }

    setIsSubmitting(true);
    try {
      const sale = await createSale({
        items: cart
          .filter((item) => item.type === "product")
          .map((item) => ({
            productId: item.id,
            quantity: item.quantity,
          })),
        promotions: cart
          .filter((item) => item.type === "promotion")
          .map((item) => ({
            promotionId: item.id,
            quantity: item.quantity,
            items: item.promotionItems,
          })),
        customerId: isAccountSale ? selectedCustomerId : undefined,
        isPaid: !isAccountSale,
        paymentMethod,
        discountPercentage,
      });
      // Acceso directo opcional al comprobante, sin frenar la siguiente venta
      toast.success("Venta registrada exitosamente", {
        duration: 8000,
        action: sale
          ? { label: "Comprobante", onClick: () => setReceiptSale(sale) }
          : undefined,
      });
      clearCart();
      setIsAccountSale(false);
      setSelectedCustomerId("");
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || "Error al registrar la venta");
    } finally {
      setIsSubmitting(false);
    }
  }

  // ─── Cart Panel Content (reused in desktop + mobile sheet) ───
  const CartContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-auto px-4 py-2">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-8">
            <ShoppingCart className="h-12 w-12 text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">
              Tu carrito esta vacio
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Toca un producto para agregarlo
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {cart.map((item) => (
              <div
                key={item.cartId}
                className="rounded-lg border border-border/50 p-3 space-y-3"
              >
                {/* Fila 1: icono + nombre + badge */}
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                    ) : (
                      <Wine className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <p className="text-base font-medium leading-tight line-clamp-2">
                        {item.name}
                      </p>
                      {item.type === "promotion" && (
                        <Badge variant="secondary" className="text-[10px] h-5 px-1.5 shrink-0">
                          Promo
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {item.type === "promotion"
                        ? item.promotionType === "DYNAMIC"
                          ? item.promotionItems
                              ?.map((i) => {
                                const name = localProducts.find((p) => p.id === i.productId)?.name || "Producto";
                                return i.quantity > 1 ? `${i.quantity} x ${name}` : name;
                              })
                              .join(" + ")
                          : "Combo"
                        : item.style}
                    </p>
                  </div>
                </div>

                {/* Fila 2: precio + controles */}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-semibold text-[#7b1f3a]">
                    {formatPrice(item.salePrice * item.quantity)}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => updateQuantity(item.cartId, -1)}
                      disabled={item.quantity <= 1}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="w-7 text-center text-sm font-medium">
                      {item.quantity}
                    </span>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => updateQuantity(item.cartId, 1)}
                      disabled={item.quantity >= item.availableStock}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeFromCart(item.cartId)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border/50 p-4 space-y-3 bg-card">
        <button
          type="button"
          onClick={() => setIsPaymentExpanded((v) => !v)}
          className="sm:hidden flex w-full items-center justify-between gap-3 rounded-lg border border-border/50 bg-background px-3 py-2.5 text-left"
        >
          <span className="text-xs text-muted-foreground">Forma de pago</span>
          <span className="text-sm font-medium flex items-center gap-1">
            {getPaymentMethodLabel(paymentMethod)}
            <ChevronDown
              className={cn(
                "h-4 w-4 text-muted-foreground transition-transform",
                isPaymentExpanded && "rotate-180"
              )}
            />
          </span>
        </button>

        <div className={cn("space-y-3", !isPaymentExpanded && "hidden sm:block")}>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground hidden sm:block">Forma de pago</Label>
            <Select
              value={paymentMethod}
              onValueChange={(value) =>
                handlePaymentMethodChange(value as keyof typeof paymentMethodLabels)
              }
            >
              <SelectTrigger className="w-full bg-background">
                <SelectValue>{getPaymentMethodLabel(paymentMethod)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CASH">Efectivo</SelectItem>
                <SelectItem value="CREDIT_CARD">Tarjeta de crédito</SelectItem>
                <SelectItem value="DEBIT_CARD">Tarjeta de débito</SelectItem>
                <SelectItem value="TRANSFER">Transferencia</SelectItem>
                <SelectItem value="DIGITAL_WALLET">Billetera digital</SelectItem>
                <SelectItem value="ACCOUNT">Cuenta corriente</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {cart.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Percent className="h-3 w-3" />
                Descuento rápido
              </Label>
              <div className="flex gap-2">
                {[0, 5, 10, 20].map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setDiscountPercentage(pct)}
                    className={`flex-1 rounded-lg px-2 py-2 text-xs font-medium transition-colors ${
                      discountPercentage === pct
                        ? "bg-[#7b1f3a] text-white"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {pct > 0 ? `-${pct}%` : "Sin dto."}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {discountPercentage > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Descuento ({discountPercentage}%)
              </span>
              <span className="text-emerald-600">-{formatPrice(discountAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {cartCount} {cartCount === 1 ? "ítem" : "ítems"}
            </span>
            <span className="font-heading text-2xl font-bold text-[#7b1f3a]">
              {formatPrice(total)}
            </span>
          </div>
        </div>
        {cart.length > 0 && (
          <Button
            variant="outline"
            size="xl"
            className="w-full"
            onClick={clearCart}
            disabled={isSubmitting}
          >
            Cancelar Venta
          </Button>
        )}
        <Button
          size="xl"
          className="w-full"
          disabled={cart.length === 0 || isSubmitting}
          onClick={handleSubmit}
        >
          {isSubmitting ? (
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          ) : (
            <Check className="mr-2 h-5 w-5" />
          )}
          Confirmar Venta
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col lg:flex-row gap-0 lg:gap-4 h-[calc(100vh-8rem)] lg:h-[calc(100vh-6rem)] -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 h-auto">
      {/* ─── LEFT: Product Grid ─── */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-8 pb-2 sm:pb-3 space-y-2 sm:space-y-3">
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground hidden sm:block">
            Nueva Venta
          </h2>
          <div className="flex items-center gap-3">
            <SearchInput
              placeholder={viewMode === "products" ? "Buscar productos..." : "Buscar promos..."}
              value={search}
              onValueChange={setSearch}
              className="flex-1"
              inputClassName="pl-10 h-10 sm:h-12 text-sm sm:text-base"
              iconClassName="h-5 w-5"
              autoFocus
            />
            {viewMode === "products" && canCreateProduct && (
              <QuickProductDialog
                categories={categories.map((name) => ({
                  id: localProducts.find((p) => p.category?.name === name)?.category?.id || name,
                  name,
                }))}
                onProductCreated={handleProductCreated}
              />
            )}
            <Link
              href="/ventas"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">Historial</span>
            </Link>
          </div>

          {/* View mode toggle */}
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode("products")}
              className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium transition-colors ${
                viewMode === "products"
                  ? "bg-[#7b1f3a] text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              Productos
            </button>
            <button
              onClick={() => setViewMode("promotions")}
              className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium transition-colors ${
                viewMode === "promotions"
                  ? "bg-[#7b1f3a] text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              Promos
            </button>
          </div>

          {/* Category chips */}
          {viewMode === "products" && categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium transition-colors ${
                  selectedCategory === null
                    ? "bg-[#7b1f3a] text-white"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                Todos
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() =>
                    setSelectedCategory(cat === selectedCategory ? null : cat)
                  }
                  className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? "bg-[#7b1f3a] text-white"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            {viewMode === "products"
              ? `${filteredProducts.length} productos disponibles`
              : `${filteredPromotions.length} promos disponibles`}
          </p>
        </div>

        {/* Customer selection */}
        {customers.length > 0 && (
          <div className="sm:rounded-lg border border-border/50 bg-muted/30 overflow-hidden sm:ml-8 mb-3">
            <button
              type="button"
              onClick={() => setIsCustomerExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left outline-none focus:outline-none active:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:bg-muted/50"
            >
              <div className="flex items-center gap-2 min-w-0">
                <User className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="text-sm font-medium truncate">
                  {selectedCustomerId
                    ? customers.find((c) => c.id === selectedCustomerId)?.name
                    : "Venta de contado"}
                </span>
                {isAccountSale && (
                  <Badge variant="secondary" className="text-[10px] h-5 px-1.5 shrink-0">
                    Cuenta corriente
                  </Badge>
                )}
              </div>
              <ChevronDown
                className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${
                  isCustomerExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {isCustomerExpanded && (
              <div className="border-t border-border/50 p-3 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <div className="flex-1 w-full sm:w-auto">
                    <Label className="text-xs text-muted-foreground mb-1.5 block">
                      Cliente
                    </Label>
                    <Select
                      value={selectedCustomerId}
                      onValueChange={(value) => {
                        setSelectedCustomerId(value || "");
                        if (value && !isAccountSale) handleAccountSaleChange(true);
                      }}
                    >
                      <SelectTrigger className="w-full sm:w-[280px] bg-background">
                        <SelectValue placeholder="Seleccionar cliente...">
                          {customers.find((c) => c.id === selectedCustomerId)?.name ||
                            "Seleccionar cliente..."}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Venta de contado</SelectItem>
                        {customers.map((customer) => (
                          <SelectItem key={customer.id} value={customer.id}>
                            {customer.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 pt-0 sm:pt-5">
                    <Checkbox
                      id="account-sale"
                      checked={isAccountSale}
                      onCheckedChange={(checked) => handleAccountSaleChange(!!checked)}
                    />
                    <Label htmlFor="account-sale" className="text-sm cursor-pointer">
                      Cuenta corriente
                    </Label>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Product / Promo Grid */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-2 sm:pb-4">
          {viewMode === "products" ? (
            filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center">
                <Package className="h-12 w-12 text-muted-foreground/30 mb-3" />
                <p className="text-sm text-muted-foreground">
                  No se encontraron productos
                </p>
                {canCreateProduct && (
                  <QuickProductDialog
                    categories={categories.map((name) => ({
                      id: localProducts.find((p) => p.category?.name === name)?.category?.id || name,
                      name,
                    }))}
                    onProductCreated={handleProductCreated}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-4 gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Crear producto rápido
                    </Button>
                  </QuickProductDialog>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 h-full content-start">
                {filteredProducts.map((product) => {
                  const inCart = cart.find((c) => c.id === product.id && c.type === "product");
                  const isLowStock = product.currentStock <= product.minStock;
                  return (
                    <button
                      key={product.id}
                      onClick={() => addProductToCart(product)}
                      className="group relative flex flex-row sm:flex-col items-stretch gap-3 sm:gap-0 rounded-xl border border-border/50 bg-card p-3 text-left transition-all hover:shadow-md hover:border-[#7b1f3a]/30 active:scale-[0.98]"
                    >
                      {/* Icon / Image */}
                      <div className="flex h-10 w-10 shrink-0 sm:h-28 sm:w-full items-center justify-center rounded-lg sm:rounded-xl bg-muted sm:mb-3 overflow-hidden">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ProductTypeIcon
                            type={product.productType}
                            category={product.category?.name}
                            className="h-5 w-5 sm:h-10 sm:w-10"
                          />
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex flex-col flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm sm:text-base font-medium leading-tight line-clamp-2">
                            {product.name}
                          </p>
                          {inCart && (
                            <Badge
                              variant="secondary"
                              className="h-5 px-1.5 text-[10px] bg-[#7b1f3a]/10 text-[#7b1f3a] shrink-0"
                            >
                              {inCart.quantity}
                            </Badge>
                          )}
                        </div>
                        {product.style && (
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {product.style}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-auto pt-2 sm:border-t border-border/30">
                          <span className="text-sm sm:text-base font-bold text-[#7b1f3a]">
                            {formatPrice(Number(product.salePrice))}
                          </span>
                          <span
                            className={`text-[10px] sm:text-xs font-medium ${
                              isLowStock ? "text-amber-600" : "text-muted-foreground"
                            }`}
                          >
                            {product.currentStock} u.
                          </span>
                        </div>
                      </div>

                      {/* Low stock indicator */}
                      {isLowStock && (
                        <div className="absolute top-2 right-2">
                          <Badge
                            variant="outline"
                            className="h-5 text-[9px] border-amber-200 bg-amber-50 text-amber-700"
                          >
                            Bajo
                          </Badge>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )
          ) : filteredPromotions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <Tag className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">
                No hay promos disponibles
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 h-full content-start">
              {filteredPromotions.map((promotion) => {
                // Suma todas las líneas de la promo (una por cada combinación elegida)
                const inCartQuantity = cart
                  .filter((c) => c.id === promotion.id && c.type === "promotion")
                  .reduce((sum, c) => sum + c.quantity, 0);
                const isDynamic = promotion.type === "DYNAMIC";

                const cardContent = (
                  <div className="group relative flex flex-row sm:flex-col items-stretch gap-3 sm:gap-0 rounded-xl border border-border/50 bg-card p-3 text-left transition-all hover:shadow-md hover:border-[#7b1f3a]/30 active:scale-[0.98]">
                    {/* Icon */}
                    <div className="flex h-10 w-10 shrink-0 sm:h-28 sm:w-full items-center justify-center rounded-lg sm:rounded-xl bg-muted sm:mb-3 overflow-hidden">
                      {promotion.items?.[0]?.product?.image ? (
                        <img
                          src={promotion.items[0].product.image}
                          alt={promotion.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Tag className="h-5 w-5 sm:h-10 sm:w-10 text-muted-foreground/60" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex flex-col flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm sm:text-base font-medium leading-tight line-clamp-2">
                          {promotion.name}
                        </p>
                        {inCartQuantity > 0 && (
                          <Badge
                            variant="secondary"
                            className="h-5 px-1.5 text-[10px] bg-[#7b1f3a]/10 text-[#7b1f3a] shrink-0"
                          >
                            {inCartQuantity}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {isDynamic
                          ? `Elegí ${promotion.requiredItemCount} productos de ${promotion.items?.length || 0} opciones`
                          : promotion.items?.map((i: any) => `${i.quantity} × ${i.product?.name}`).join(", ")}
                      </p>
                      <div className="flex items-center justify-between mt-auto pt-2 sm:border-t border-border/30">
                        <span className="text-sm sm:text-base font-bold text-[#7b1f3a]">
                          {formatPrice(Number(promotion.salePrice))}
                        </span>
                        <span className="text-[10px] sm:text-xs font-medium text-muted-foreground">
                          {isDynamic ? "Dinámica" : `${promotion.availableStock} disp.`}
                        </span>
                      </div>
                    </div>
                  </div>
                );

                return isDynamic ? (
                  <PromotionPickerDialog
                    key={promotion.id}
                    promotion={promotion}
                    trigger={cardContent}
                    onConfirm={(items) => addPromotionToCart(promotion, items)}
                  />
                ) : (
                  <button key={promotion.id} onClick={() => addPromotionToCart(promotion)}>
                    {cardContent}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── RIGHT: Cart (Desktop) ─── */}
      <div className="hidden lg:flex w-[380px] flex-col border-l border-border/50 bg-card">
        <div className="px-4 py-3 border-b border-border/50">
          <h3 className="font-heading text-base font-semibold flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-[#7b1f3a]" />
            Venta Actual
            {cartCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {cartCount}
              </Badge>
            )}
          </h3>
        </div>
        <CartContent />
      </div>

      {/* ─── MOBILE: Cart Bottom Bar + Sheet ─── */}
      <div className="lg:hidden shrink-0">
        {cart.length > 0 && (
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border/50 px-4 py-3 shadow-lg">
            <div className="flex items-center gap-3">
              <Sheet>
                <SheetTrigger>
                  <div className="inline-flex shrink-0 items-center justify-center rounded-md text-sm font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#7b1f3a]/20 disabled:pointer-events-none disabled:opacity-50 h-11 gap-2 px-3 border border-input bg-background hover:bg-accent hover:text-foreground cursor-pointer">
                    <ShoppingCart className="h-4 w-4" />
                    {cartCount}
                  </div>
                </SheetTrigger>
                <SheetContent side="bottom" className="!h-dvh p-0 flex flex-col overflow-hidden">
                  <SheetHeader className="px-4 py-3 border-b border-border/50">
                    <SheetTitle className="flex items-center gap-2">
                      <ShoppingCart className="h-4 w-4 text-[#7b1f3a]" />
                      Venta Actual
                    </SheetTitle>
                  </SheetHeader>
                  <div className="flex-1 overflow-hidden">
                    <CartContent />
                  </div>
                </SheetContent>
              </Sheet>

              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground truncate">
                  {cartCount} {cartCount === 1 ? "ítem" : "ítems"}
                </p>
                <p className="font-heading text-lg font-bold text-[#7b1f3a] truncate">
                  {formatPrice(total)}
                </p>
              </div>

              <Button
                size="xl"
                className="shrink-0 bg-[#7b1f3a] hover:bg-[#5a1530] text-white h-11 px-5"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    Cobrar
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>

      {business && (
        <ReceiptDialog
          sale={receiptSale}
          business={business}
          open={receiptSale !== null}
          onOpenChange={(open) => !open && setReceiptSale(null)}
        />
      )}
    </div>
  );
}
