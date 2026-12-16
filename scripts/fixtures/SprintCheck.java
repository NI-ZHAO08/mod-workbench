package studio.jadeworkshop;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.level.*;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraft.world.item.*;
import net.minecraft.world.item.crafting.*;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.core.component.DataComponents;
import net.minecraft.server.MinecraftServer;
import static studio.jadeworkshop.registry.ModItems.*;
import static studio.jadeworkshop.registry.ModBlocks.*;
import java.util.*;

public class SprintCheck implements ClientModInitializer {
    boolean started;
    volatile boolean done;
    long deadline;
    public void onInitializeClient() {
        deadline=System.currentTimeMillis()+150000L;
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            try { checkAll(server); System.out.println("SPRINT_PASS"); }
            catch(Throwable e) { System.out.println("SPRINT_FAIL " + e); e.printStackTrace(); }
            finally { done=true; }
        });
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            if(System.currentTimeMillis()>deadline) { System.out.println("SPRINT_FAIL timeout"); client.stop(); return; }
            if(done && client.player!=null) { client.stop(); return; }
            if(!started && client.screen instanceof TitleScreen && client.getOverlay()==null){
                started=true;
                System.out.println("SPRINT_START");
                var config=WorldDataConfiguration.DEFAULT;
                client.createWorldOpenFlows().createFreshLevel("Probe"+System.currentTimeMillis(),
                  new LevelSettings("Probe",GameType.CREATIVE,false,Difficulty.PEACEFUL,true,new GameRules(config.enabledFeatures()),config),
                  WorldOptions.defaultWithRandomSeed(), WorldPresets::createNormalWorldDimensions,client.screen);
            }
        });
    }
    static void check(boolean value,String message){
        if(!value)throw new IllegalStateException(message);
        System.out.println("SPRINT_OK "+message);
    }
    static void craft(MinecraftServer server,Item expected,int count,int w,String pattern) {
        List<ItemStack> slots=new ArrayList<>();
        for(char ch:pattern.toCharArray()) slots.add(switch(ch) {
            case 'M' -> new ItemStack(JADE);
            case 'S' -> new ItemStack(Items.STICK);
            case 'A' -> new ItemStack(Items.AMETHYST_SHARD);
            case 'G' -> new ItemStack(Items.GOLD_INGOT);
            case 'B' -> new ItemStack(JADE_BLOCK);
            case 'W' -> new ItemStack(Items.WHEAT);
            default -> ItemStack.EMPTY;
        });
        var input=CraftingInput.of(w,pattern.length()/w,slots);
        var recipe=server.getRecipeManager().getRecipeFor(RecipeType.CRAFTING,input,server.overworld()).orElseThrow(()->new IllegalStateException("missing "+expected));
        var output=recipe.value().assemble(input,server.registryAccess());
        check(output.is(expected)&&output.getCount()==count,"craft "+expected+" x"+count);
    }
    static void checkAll(MinecraftServer s) {
        check(s.getRecipeManager().getRecipes().stream().filter(r->r.id().identifier().getNamespace().equals("jade_workshop")).count()==11,"11 recipes");
        craft(s,JADE,1,2,"AGGA"); craft(s,JADE_BLOCK.asItem(),1,3,"MMMMMMMMM"); craft(s,JADE,9,1,"B");
        craft(s,JADE_COOKIE,4,3,"WMW"); craft(s,JADE_PICKAXE,1,3,"MMM S  S "); craft(s,JADE_SHOVEL,1,1,"MSS"); craft(s,JADE_HOE,1,2,"MM S S");
        craft(s,JADE_HELMET,1,3,"MMMM M"); craft(s,JADE_CHESTPLATE,1,3,"M MMMMMMM"); craft(s,JADE_LEGGINGS,1,3,"MMMM MM M"); craft(s,JADE_BOOTS,1,3,"M MM M");
        for(var e:Map.of(JADE_HELMET,EquipmentSlot.HEAD,JADE_CHESTPLATE,EquipmentSlot.CHEST,JADE_LEGGINGS,EquipmentSlot.LEGS,JADE_BOOTS,EquipmentSlot.FEET).entrySet()){
            var stack=new ItemStack(e.getKey());
            check(stack.get(DataComponents.EQUIPPABLE).slot()==e.getValue() && stack.isDamageableItem() && stack.has(DataComponents.ATTRIBUTE_MODIFIERS),"gear "+e.getKey());
        }
        check(new ItemStack(JADE_PICKAXE).isCorrectToolForDrops(Blocks.DIAMOND_ORE.defaultBlockState()),"diamond ore");
        check(new ItemStack(JADE_SHOVEL).getDestroySpeed(Blocks.DIRT.defaultBlockState())>1,"shovel");
        check(new ItemStack(JADE_HOE).getDestroySpeed(Blocks.HAY_BLOCK.defaultBlockState())>1,"hoe");
        check(JADE_BLOCK.defaultBlockState().getLightEmission()==12,"light level");
        check(new ItemStack(JADE_COOKIE).get(DataComponents.FOOD).nutrition()==5,"food");
    }
}
