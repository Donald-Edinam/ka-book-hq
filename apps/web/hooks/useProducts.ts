"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { apiClient } from "@/lib/api/axios";

export interface ApiProduct {
  id: string;
  shopId: string;
  name: string;
  category: string;
  pricePesewas: number;
  photoUrl: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PRODUCTS_KEY = ["products"] as const;

export function useProducts() {
  return useQuery({
    queryKey: PRODUCTS_KEY,
    queryFn: async (): Promise<ApiProduct[]> => {
      const res = await apiClient.get<{ products: ApiProduct[] }>("/products");
      return res.data.products;
    },
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name: string;
      category: string;
      pricePesewas: number;
      photoUrl?: string | null;
    }) => {
      const res = await apiClient.post<{ product: ApiProduct }>(
        "/products",
        payload,
      );
      return res.data.product;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: PRODUCTS_KEY });
    },
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: {
      id: string;
      name?: string;
      category?: string;
      pricePesewas?: number;
      photoUrl?: string | null;
      active?: boolean;
    }) => {
      const res = await apiClient.patch<{ product: ApiProduct }>(
        `/products/${id}`,
        payload,
      );
      return res.data.product;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: PRODUCTS_KEY });
    },
  });
}

export function useUploadProductPhoto() {
  return useMutation({
    mutationFn: async (file: File): Promise<string> => {
      const res = await apiClient.post<{
        upload: {
          uploadUrl: string;
          publicUrl: string;
          method?: string;
        };
      }>("/uploads/product-photo", {
        contentType: file.type,
        sizeBytes: file.size,
      });

      const { uploadUrl, publicUrl } = res.data.upload;
      await axios.put(uploadUrl, file, {
        headers: { "Content-Type": file.type },
      });

      return publicUrl;
    },
  });
}
