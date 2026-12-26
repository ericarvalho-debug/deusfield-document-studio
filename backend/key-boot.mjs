// Precisa ser o primeiro import do servidor: os outros módulos leem as chaves ao carregar.
import "dotenv/config";
import { keyPool, rotatingFetch } from "./key-pool.mjs";

globalThis.fetch = rotatingFetch(keyPool, globalThis.fetch);
