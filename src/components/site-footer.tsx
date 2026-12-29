export default function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="shell flex flex-col justify-between gap-2 py-8 text-sm text-muted-foreground sm:flex-row">
        <span><strong className="text-foreground">ensamblia</strong> · Creado por Vicente Sampson</span>
        <span>Precios y stock sujetos a cambios. Confírmalos en cada tienda.</span>
      </div>
    </footer>
  );
}
