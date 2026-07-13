import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

export async function listLocations() {
  const { data } = await api.get("/locations");
  return data;
}

export async function createLocation(payload) {
  const { data } = await api.post("/locations", payload);
  return data;
}

export async function updateLocation(id, payload) {
  const { data } = await api.put(`/locations/${id}`, payload);
  return data;
}

export async function getLocation(id) {
  const { data } = await api.get(`/locations/${id}`);
  return data;
}

export async function deleteLocation(id) {
  const { data } = await api.delete(`/locations/${id}`);
  return data;
}
