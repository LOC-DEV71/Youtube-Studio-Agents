// Reads the reminders the Studio page and Kaori keep in tro-ly\nhac.json (vite.agent.reminders.ts writes it).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;

static class Reminders
{
    class One { public string id { get; set; } public string title { get; set; } public string due { get; set; } public int before { get; set; } }

    /** What is due today and was not said yet; remembers it as said. */
    public static List<string> Due(string file, DateTime today, HashSet<string> said)
    {
        var lines = new List<string>();
        if (!File.Exists(file)) return lines;
        var all = new JavaScriptSerializer().Deserialize<List<One>>(File.ReadAllText(file));
        foreach (var one in all.OrderBy(r => r.due))
        {
            var due = DateTime.ParseExact(one.due, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            int left = (due - today).Days;
            if (left > one.before || !said.Add(one.id + one.due + today.ToString("yyyyMMdd"))) continue;
            lines.Add(one.title + ": " + (left < 0 ? "quá " + -left + " ngày" : left == 0 ? "hôm nay" : "còn " + left + " ngày"));
        }
        return lines;
    }
}
