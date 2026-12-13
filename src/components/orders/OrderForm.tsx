"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CountryPhoneInput } from "@/components/ui/phone-input";
import { useAuth } from "@/hooks/AuthContext";
import { countryService } from "@/services/countryService";
import { itemService } from "@/services/itemService";
import { validatePhone } from "@/lib/phoneCountries";
import { CreateOrderData, Item, Order } from "@/types";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

const addressSchema = z.object({
  address: z.string().min(1, "Address address is required"),
  city: z.string().min(1, "City is required"),
  country: z.string().min(1, "Country is required"),
  zipCode: z.string().min(1, "ZIP/Postal Code is required"),
});

const contactSchema = z.object({
  name: z.string().min(1, "Name is required"),
  phone: z
    .string()
    .min(1, "Phone number is required")
    .refine((v) => validatePhone(v).valid, {
      message: "Enter a valid phone number for the selected country",
    }),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  address: addressSchema,
});

const parcelItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  hsCode: z.string().max(20, "HS code is too long").optional(),
  quantity: z.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.number().min(0, "Unit price cannot be negative"),
  totalPrice: z.number().min(0, "Total price cannot be negative"),
  weight: z.number().optional(),
});

const orderFormSchema = z.object({
  parcel: z.object({
    from: z.string().min(1, "Origin country is required"),
    to: z.string().min(1, "Destination country is required"),
    weight: z.number().min(0.1, "Weight must be at least 0.1 kg"),
    dimensions: z.object({
      length: z.number(),
      width: z.number(),
      height: z.number(),
    }),
    orderType: z.enum(["document", "parcel", "e-commerce"]),
    priority: z.enum(["normal", "express", "super-express", "tax-paid"]),
    packagingType: z.string(),
    boxCount: z.number(),
    customerNote: z.string().optional(),
    sender: contactSchema,
    receiver: contactSchema,
    item: z.array(parcelItemSchema).optional(),
  }),
});

type OrderFormData = z.infer<typeof orderFormSchema>;

interface OrderFormProps {
  order?: Order;
  onSubmit: (data: CreateOrderData) => void;
  onCancel: () => void;
  loading?: boolean;
}

/**
 * Country values can arrive either as an id string or as a populated document
 * when an existing order is edited. Always submit the id.
 */
function toCountryId(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;

  if (typeof value === "object") {
    const raw = value as { _id?: unknown; id?: unknown };
    const id = raw._id ?? raw.id;
    if (typeof id === "string") return id;
    if (id && typeof (id as { toString?: unknown }).toString === "function") {
      const str = String(id);
      return str === "[object Object]" ? "" : str;
    }
  }

  return "";
}

export function OrderForm({
  order,
  onSubmit,
  onCancel,
  loading = false,
}: OrderFormProps) {
  const { user } = useAuth();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [countries, setCountries] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<Item[]>([]);

  const form = useForm<OrderFormData, unknown, OrderFormData>({
    resolver: zodResolver(orderFormSchema),
    // @ts-expect-error - orderType vocabulary differs from model on edit
    defaultValues: order
      ? {
          parcel: {
            from: toCountryId(order.parcel.from),
            to: toCountryId(order.parcel.to),
            weight: order.parcel.weight,
            dimensions: order.parcel.dimensions || {
              length: 0,
              width: 0,
              height: 0,
            },
            packagingType: order.parcel.packagingType || "",
            boxCount: order.parcel.boxCount || 0,
            orderType: order.parcel.orderType,
            priority: order.parcel.priority,
            
            customerNote: order.parcel.customerNote || "",
            sender: {
              ...order.parcel.sender,
              address: {
                ...order.parcel.sender.address,
                country: toCountryId(order.parcel.sender.address.country),
              },
            },
            receiver: {
              ...order.parcel.receiver,
              address: {
                ...order.parcel.receiver.address,
                country: toCountryId(order.parcel.receiver.address.country),
              },
            },
            item: (order.parcel.item || []).map((it) => ({
              ...it,
              hsCode: it.hsCode || "",
            })),
          },
        }
      : {
          parcel: {
            from: "",
            to: "",
            weight: 0,
            packagingType: "",
            boxCount: 0,
            dimensions: { length: 0, width: 0, height: 0 },
            orderType: "parcel",
            priority: "normal",
            customerNote: "",
            sender: {
              name: "",
              phone: "",
              email: "",
              address: {
                address: "",
                city: "",
                country: "",
                zipCode: "",
              },
            },
            receiver: {
              name: "",
              phone: "",
              email: "",
              address: {
                address: "",
                city: "",
                country: "",
                zipCode: "",
              },
            },
            item: [],
          },
        },
  });

  useEffect(() => {
    const loadCountries = async () => {
      try {
        const response = await countryService.getActiveCountries();

        if (response.status == 200 && response.data) {
          setCountries(
            Array.isArray(response.data) ? response.data : [response.data]
          );
        }
      } catch (error) {
        console.error("Failed to load countries:", error);
      }
    };
    loadCountries();
  }, []);

  useEffect(() => {
    const loadCatalogItems = async () => {
      try {
        const response = await itemService.getActiveItems();
        if (response.status == 200 && Array.isArray(response.data)) {
          setCatalogItems(response.data);
        }
      } catch (error) {
        // The catalog is only a convenience; manual entry must still work.
        console.error("Failed to load item catalog:", error);
      }
    };
    loadCatalogItems();
  }, []);

  const canManageItems =
    ["super_admin", "admin", "moderator"].includes(user?.role || "");

  /**
   * When a typed name matches a saved item, copy its default price into the
   * row. Names that do not match stay exactly as typed (manual entry).
   */
  const applyCatalogItem = (
    index: number,
    name: string,
    onChange: (value: string) => void
  ) => {
    onChange(name);

    const match = catalogItems.find(
      (catalogItem) =>
        catalogItem.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (!match) return;

    const quantity = form.getValues(`parcel.item.${index}.quantity`) || 1;
    const unitPrice = Number(match.defaultPrice) || 0;

    form.setValue(`parcel.item.${index}.unitPrice`, unitPrice, {
      shouldValidate: true,
      shouldDirty: true,
    });
    form.setValue(`parcel.item.${index}.hsCode`, match.hsCode || "", {
      shouldValidate: true,
      shouldDirty: true,
    });
    form.setValue(
      `parcel.item.${index}.totalPrice`,
      Number((quantity * unitPrice).toFixed(2)),
      { shouldValidate: true, shouldDirty: true }
    );
  };

  const handleSubmit = (data: OrderFormData) => {
    // Normalize country values to ids so a populated document can never be
    // stringified into "[object Object]" by the API.
    const normalized: OrderFormData = {
      parcel: {
        ...data.parcel,
        from: toCountryId(data.parcel.from),
        to: toCountryId(data.parcel.to),
        sender: {
          ...data.parcel.sender,
          address: {
            ...data.parcel.sender.address,
            country: toCountryId(data.parcel.sender.address.country),
          },
        },
        receiver: {
          ...data.parcel.receiver,
          address: {
            ...data.parcel.receiver.address,
            country: toCountryId(data.parcel.receiver.address.country),
          },
        },
      },
    };

    // Calculate total prices for items
    if (normalized.parcel.item) {
      normalized.parcel.item.forEach((item) => {
        item.totalPrice = item.quantity * item.unitPrice;
      });
    }

    onSubmit(normalized);
  };

  return (
    <Form {...form}>
      <form 
      
      onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {/* Parcel Information */}
        <Card data-testid="parcel-info-card">
          <CardHeader>
            <CardTitle>Parcel Information</CardTitle>
            <CardDescription>Basic details about the shipment</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="parcel.from"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Origin Country</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || undefined}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="from-country-select">
                          <SelectValue placeholder="Select origin country" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {countries.map((country) => (
                          <SelectItem key={country._id} value={country._id}>
                            {country.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parcel.to"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Destination Country</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || undefined}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="to-country-select">
                          <SelectValue placeholder="Select destination country" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {countries.map((country) => (
                          <SelectItem key={country._id} value={country._id}>
                            {country.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="parcel.weight"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Weight (kg)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.1"
                        placeholder="0.0"
                        {...field}
                        onChange={(e) =>
                          field.onChange(parseFloat(e.target.value) || 0)
                        }
                        data-testid="parcel-weight"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parcel.orderType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Service Type</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || undefined}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="order-type-select">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="document">Document</SelectItem>
                        <SelectItem value="parcel">Parcel</SelectItem>
                        <SelectItem value="e-commerce">E-Commerce</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parcel.priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Priority</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || undefined}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="priority-select">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="normal">Normal</SelectItem>
                        <SelectItem value="express">Express</SelectItem>
                        <SelectItem value="super-express">
                          Super Express
                        </SelectItem>
                        <SelectItem value="tax-paid">Tax Paid</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="parcel.customerNote"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Additional details about the parcel..."
                      {...field}
                      data-testid="parcel-description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />


            <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="rounded-lg border p-4 space-y-4">
          <p className="text-base font-semibold">Box / Packaging Information</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="parcel.packagingType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Packaging Type</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value || undefined}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="packaging-type-select">
                        <SelectValue placeholder="Select packaging" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Box">Box</SelectItem>
                      <SelectItem value="Carton">Carton</SelectItem>
                      <SelectItem value="Envelope">Envelope</SelectItem>
                      <SelectItem value="Pallet">Pallet</SelectItem>
                      <SelectItem value="Crate">Crate</SelectItem>
                      <SelectItem value="Custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="parcel.boxCount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Number of Boxes</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      {...field}
                      onChange={(e) =>
                        field.onChange(parseInt(e.target.value) || 0)
                      }
                      data-testid="box-count"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="parcel.dimensions.length"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Length (cm)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="0"
                      {...field}
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="parcel.dimensions.width"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Width (cm)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="0"
                      {...field}
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="parcel.dimensions.height"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Height (cm)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="0"
                      {...field}
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <FormLabel className="text-base font-semibold">
            Parcel Items
          </FormLabel>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                form.setValue("parcel.item", [
                  ...(form.getValues("parcel.item") || []),
                  { name: "", hsCode: "", quantity: 1, unitPrice: 0, totalPrice: 0 },
                ])
              }
              className="text-sm text-blue-600 hover:underline"
            >
              + Add Item
            </button>
            {canManageItems && (
              <Link
                href="/dashboard/items"
                className="text-sm text-muted-foreground hover:underline"
              >
                Manage items
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {(form.watch("parcel.item") || []).map((item, index) => (
          <div
            key={index}
            className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end border p-3 rounded-lg"
          >
            <FormField
              control={form.control}
              name={`parcel.item.${index}.name`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Item Name</FormLabel>
                  <FormControl>
                    <Input
                      list={`item-catalog-${index}`}
                      placeholder="Search saved items or type a new name"
                      {...field}
                      onChange={(e) =>
                        applyCatalogItem(index, e.target.value, field.onChange)
                      }
                    />
                  </FormControl>
                  <datalist id={`item-catalog-${index}`}>
                    {catalogItems.map((catalogItem) => (
                      <option key={catalogItem._id} value={catalogItem.name}>
                        {`$${Number(catalogItem.defaultPrice || 0).toFixed(2)} / ${
                          catalogItem.unit || "pcs"
                        }${catalogItem.hsCode ? ` · HS ${catalogItem.hsCode}` : ""}`}
                      </option>
                    ))}
                  </datalist>
                  <FormDescription>
                    Select a saved item or type a new name manually.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`parcel.item.${index}.hsCode`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>HS Code</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g. 6109.10.00"
                      {...field}
                      value={field.value ?? ""}
                      data-testid={`order-item-hs-code-${index}`}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`parcel.item.${index}.quantity`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Qty</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field}
                      onChange={(e) => {
                        const value = parseInt(e.target.value) || 0;
                  
                        field.onChange(value);
                        const items = form.getValues("parcel.item") ?? [];
                        const unit = items[index]?.unitPrice || 0;
                        form.setValue(
                          `parcel.item.${index}.totalPrice`,
                          value * unit
                        );
                      }}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`parcel.item.${index}.unitPrice`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Unit Price</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      onChange={(e) => {
                        const value = parseFloat(e.target.value) || 0;
                        field.onChange(value);
                        const items = form.getValues("parcel.item") ?? [];
                        const qty = items[index]?.quantity || 0;
                        form.setValue(
                          `parcel.item.${index}.totalPrice`,
                          qty * value
                        );
                      }}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`parcel.item.${index}.totalPrice`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      readOnly
                      className="bg-section"
                      {...field}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <Button
              type="button"
              variant={"default"}
              onClick={() => {
                const items = form.getValues("parcel.item") || [];
                form.setValue(
                  "parcel.item",
                  items.filter((_, i) => i !== index)
                );
              }}
              className="text-red-500 text-sm hover:underline mt-2 md:mt-6"
            >
              Remove
            </Button>
          </div>
        ))}
      </div>

    </div>
          </CardContent>
        </Card>

        {/* Sender Information */}
        <Card data-testid="sender-info-card">
          <CardHeader>
            <CardTitle>Sender Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="parcel.sender.name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter sender name"
                        {...field}
                        data-testid="sender-name"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parcel.sender.phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone Number</FormLabel>
                    <FormControl>
                      <CountryPhoneInput
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="1XXXXXXXXX"
                        dataTestId="sender-phone"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="parcel.sender.email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email Address (Optional)</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Enter email address"
                      {...field}
                      data-testid="sender-email"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Sender Address */}
            <div className="space-y-4">
              <h4 className="text-sm font-medium">Sender Address</h4>
              <div className="grid grid-cols-1 gap-4">
                <FormField
                  control={form.control}
                  name="parcel.sender.address.address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter address"
                          {...field}
                          data-testid="sender-address"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="parcel.sender.address.city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter city"
                            {...field}
                            data-testid="sender-city"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="parcel.sender.address.zipCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ZIP/Postal Code</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter ZIP code"
                            {...field}
                            data-testid="sender-zip"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="parcel.sender.address.country"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Origin Country</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value || undefined}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="sender-country-select">
                              <SelectValue placeholder="Select origin country" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {countries.map((country) => (
                              <SelectItem key={country._id} value={country._id}>
                                {country.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Receiver Information */}
        <Card data-testid="receiver-info-card">
          <CardHeader>
            <CardTitle>Receiver Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="parcel.receiver.name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter receiver name"
                        {...field}
                        data-testid="receiver-name"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parcel.receiver.phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone Number</FormLabel>
                    <FormControl>
                      <CountryPhoneInput
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="1XXXXXXXXX"
                        dataTestId="receiver-phone"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="parcel.receiver.email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email Address (Optional)</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Enter email address"
                      {...field}
                      data-testid="receiver-email"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Receiver Address */}
            <div className="space-y-4">
              <h4 className="text-sm font-medium">Receiver Address</h4>
              <div className="grid grid-cols-1 gap-4">
                <FormField
                  control={form.control}
                  name="parcel.receiver.address.address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Street Address</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter street address"
                          {...field}
                          data-testid="receiver-street"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="parcel.receiver.address.city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter city"
                            {...field}
                            data-testid="receiver-city"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="parcel.receiver.address.zipCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ZIP/Postal Code</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter ZIP code"
                            {...field}
                            data-testid="receiver-zip"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="parcel.receiver.address.country"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Destination Country</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value || undefined}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="receiver-country-select">
                              <SelectValue placeholder="Select destination country" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {countries.map((country) => (
                              <SelectItem key={country._id} value={country._id}>
                                {country.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Form Actions */}
        <div className="flex flex-wrap justify-end gap-3" data-testid="form-actions">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
            data-testid="cancel-order-btn"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={loading}
            data-testid="submit-order-btn"
          >
            {loading ? "Saving..." : order ? "Update Order" : "Create Order"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
