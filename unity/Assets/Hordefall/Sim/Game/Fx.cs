// Port de src/game/fx.ts — interface entre a simulação e a apresentação (visual/áudio/UI).
namespace Hordefall.Sim.Game
{
    public interface IFxSink
    {
        /// <summary>kind: 0 normal · 1 crítico · 2 supercrítico</summary>
        void Damage(double x, double y, double z, double amount, int kind, int enemy);
        void Burst(double x, double y, double z, int color, int count, double speed = double.NaN);
        void Lightning(double x0, double y0, double z0, double x1, double y1, double z1, int color);
        void Cone(double x, double y, double z, double angle, double range, int color);
        /// <summary>Efeito visual próprio de uma habilidade (id em content/vfx).</summary>
        void Spell(string id, double x, double y, double z, double r, int color);
        /// <summary>Uma telegrafia/golpe do céu terminou o atraso e acertou.</summary>
        void AreaFired(int kind, int art, int slot, double x, double y, double z, double r, int color);
        void Sfx(string name, double combo = double.NaN);
        void Shake(double amount);
        void Hitstop(double seconds);
        /// <summary>kind: info · warn · good · boss</summary>
        void Toast(string text, string kind = "info");
        void LevelUp();
        void ItemGet(string id);
        void PlayerHit(double amount);
    }

    public sealed class NoopFx : IFxSink
    {
        public static readonly NoopFx Instance = new NoopFx();
        public void Damage(double x, double y, double z, double amount, int kind, int enemy) { }
        public void Burst(double x, double y, double z, int color, int count, double speed = double.NaN) { }
        public void Lightning(double x0, double y0, double z0, double x1, double y1, double z1, int color) { }
        public void Cone(double x, double y, double z, double angle, double range, int color) { }
        public void Spell(string id, double x, double y, double z, double r, int color) { }
        public void AreaFired(int kind, int art, int slot, double x, double y, double z, double r, int color) { }
        public void Sfx(string name, double combo = double.NaN) { }
        public void Shake(double amount) { }
        public void Hitstop(double seconds) { }
        public void Toast(string text, string kind = "info") { }
        public void LevelUp() { }
        public void ItemGet(string id) { }
        public void PlayerHit(double amount) { }
    }
}
