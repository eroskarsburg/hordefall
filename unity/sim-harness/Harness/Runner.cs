// Executor simples: encontra métodos [Test] por reflexão, roda e resume. Código de saída 1 se algo falhar.
using System;
using System.Diagnostics;
using System.Linq;
using System.Reflection;
using NUnit.Framework;

public static class Runner
{
    public static int Main(string[] args)
    {
        string filter = args.Length > 0 ? args[0] : null;
        int pass = 0, fail = 0;
        var sw = Stopwatch.StartNew();
        var types = typeof(Runner).Assembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract && t.GetMethods().Any(m => m.GetCustomAttribute<TestAttribute>() != null))
            .OrderBy(t => t.FullName);
        foreach (var type in types)
        {
            foreach (var m in type.GetMethods().Where(m => m.GetCustomAttribute<TestAttribute>() != null).OrderBy(m => m.MetadataToken))
            {
                string name = $"{type.Name}.{m.Name}";
                if (filter != null && !name.Contains(filter)) continue;
                try
                {
                    m.Invoke(Activator.CreateInstance(type), null);
                    pass++;
                    Console.WriteLine($"  ok    {name}");
                }
                catch (TargetInvocationException e)
                {
                    fail++;
                    Console.WriteLine($"  FALHA {name}: {e.InnerException?.Message}");
                }
            }
        }
        Console.WriteLine($"{pass} passaram, {fail} falharam em {sw.ElapsedMilliseconds} ms");
        return fail == 0 ? 0 : 1;
    }
}
