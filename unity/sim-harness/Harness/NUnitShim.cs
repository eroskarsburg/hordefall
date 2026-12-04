// Substituto mínimo da API do NUnit usada nos testes da simulação.
// Só existe no harness .NET; dentro da Unity os testes usam o NUnit real (com.unity.test-framework).
using System;

namespace NUnit.Framework
{
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class TestAttribute : Attribute { }

    public sealed class AssertionException : Exception
    {
        public AssertionException(string message) : base(message) { }
    }

    public static class Assert
    {
        static string Msg(string message) => string.IsNullOrEmpty(message) ? "" : $" ({message})";

        public static void AreEqual(object expected, object actual) => AreEqual(expected, actual, null);

        public static void AreEqual(object expected, object actual, string message)
        {
            if (expected == null && actual == null) return;
            if (expected is IConvertible && actual is IConvertible && IsNumber(expected) && IsNumber(actual))
            {
                double e = Convert.ToDouble(expected), a = Convert.ToDouble(actual);
                if (e.Equals(a)) return;
                throw new AssertionException($"esperado {e:R}, veio {a:R}{Msg(message)}");
            }
            if (Equals(expected, actual)) return;
            throw new AssertionException($"esperado {expected ?? "null"}, veio {actual ?? "null"}{Msg(message)}");
        }

        public static void AreEqual(double expected, double actual, double delta, string message = null)
        {
            if (Math.Abs(expected - actual) <= delta) return;
            throw new AssertionException($"esperado {expected:R} ± {delta}, veio {actual:R}{Msg(message)}");
        }

        public static void IsTrue(bool condition, string message = null)
        {
            if (!condition) throw new AssertionException($"esperado verdadeiro{Msg(message)}");
        }

        public static void IsFalse(bool condition, string message = null)
        {
            if (condition) throw new AssertionException($"esperado falso{Msg(message)}");
        }

        public static void Fail(string message) => throw new AssertionException(message);

        static bool IsNumber(object o) =>
            o is double || o is float || o is int || o is uint || o is long || o is ulong || o is short || o is byte;
    }
}
