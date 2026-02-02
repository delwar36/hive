import sys
from pathlib import Path

# Add core to sys.path
root_dir = Path.cwd()
sys.path.append(str(root_dir / "core"))

from framework.graph.goal import Goal, SuccessCriterion
from framework.graph.node import NodeSpec
from framework.builder.workflow import GraphBuilder
from framework.utils.generation import export_complete_agent

def create_qa_agent():
    # 1. Initialize Builder
    builder = GraphBuilder("qa_agent")
    
    # 2. Set Goal
    goal = Goal(
        id="simple-qa",
        name="Simple Question Answering",
        description="Answer simple questions accurately and concisely.",
        success_criteria=[
            SuccessCriterion(
                id="factual-accuracy",
                description="The answer is factually correct",
                metric="accuracy",
                target=1.0,
                weight=0.6,
            ),
            SuccessCriterion(
                id="conciseness",
                description="The answer is brief and direct",
                metric="conciseness",
                target=1.0,
                weight=0.4,
            ),
        ],
    )
    builder.set_goal(goal)
    builder.approve("Goal defined")
    
    # 3. Add Nodes
    node = NodeSpec(
        id="answer-question",
        name="Answer Question",
        description="Answers general questions using LLM",
        node_type="llm_generate",
        system_prompt="Answer concisely. Return JSON with 'answer' key.",
        input_keys=["question"],
        output_keys=["answer"],
    )
    builder.add_node(node)
    builder.approve("Node added")
    
    # 4. Final Approval
    builder.final_approve("Ready to export")
    
    # 5. Export using the framework's utility (which also generates UI)
    export_path = root_dir / "exports" / "qa_agent"
    export_complete_agent(builder, export_path, generate_ui=True, agent_title="Goal Driven Agent")

if __name__ == "__main__":
    create_qa_agent()
