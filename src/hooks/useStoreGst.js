import { useQuery } from "@tanstack/react-query";
import api from "../../utils/api";

export default function useStoreGst() {
  const { data, isLoading } = useQuery({
    queryKey: ["store-gst"],
    queryFn: async () => {
      const res = await api.get("/store");
      const doc = res?.data?.data || res?.data || {};
      return String(doc.gstNumber || "").trim();
    },
    staleTime: 60000,
  });

  return { hasGst: Boolean(data), isGstLoading: isLoading };
}