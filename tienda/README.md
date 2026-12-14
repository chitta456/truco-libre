# Imágenes para la ficha de Google Play

- `icono-512.png`: ícono de la app (512×512, PNG de 32 bits con alfa como pide Play; sale de `public/icon.svg`).
- `grafico-destacado.jpg`: gráfico destacado (1024×500).
- `captura-1.jpg` … `captura-7.jpg`: capturas de celular (1080×1920, 9:16), en este orden.

Para rehacerlas (con la app compilada y `npx vite preview --port 4173` corriendo):

```
mkdir -p tienda/scripts/raw
node tienda/scripts/raw.cjs && node tienda/scripts/raw2.cjs   # capturas sueltas de la app
node tienda/scripts/fan.cjs                                    # abanico de cartas del inicio
node tienda/scripts/frames.cjs && node tienda/scripts/feature.cjs
```

`tienda/scripts/raw/` no se versiona. Las capturas muestran la Temporada 0 (la beta): rehacerlas cuando arranque la primera temporada.
